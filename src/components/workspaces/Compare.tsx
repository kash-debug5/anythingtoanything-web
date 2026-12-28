import { ChevronLeft, ChevronRight, FilePlus } from 'lucide-react'
import { useEffect, useRef, useState, type RefObject } from 'react'
import { diffText, type PageDiff } from '../../lib/engine/compare'
import { openDoc, readLines, renderPage } from '../../lib/pdfjs'
import type { Item } from '../../types'

/** Tints every small tile where the two pages look different. Returns how many differ. */
function tintDifferences(a: HTMLCanvasElement, b: HTMLCanvasElement) {
  const w = Math.min(a.width, b.width)
  const h = Math.min(a.height, b.height)
  const ca = a.getContext('2d')!
  const cb = b.getContext('2d')!
  const da = ca.getImageData(0, 0, w, h).data
  const db = cb.getImageData(0, 0, w, h).data
  const t = Math.max(6, Math.round(w / 110))
  let found = 0
  for (const [ctx, fill] of [[ca, 'rgb(255 122 90 / .38)'], [cb, 'rgb(60 190 120 / .36)']] as const) ctx.fillStyle = fill
  for (let y = 0; y < h; y += t)
    for (let x = 0; x < w; x += t) {
      let off = 0
      for (let j = y; j < Math.min(h, y + t); j += 2) for (let i = x; i < Math.min(w, x + t); i += 2) if (Math.abs(da[(j * w + i) * 4 + 1] - db[(j * w + i) * 4 + 1]) > 60) off++
      if (off > 1) {
        found++
        ca.fillRect(x, y, t, t)
        cb.fillRect(x, y, t, t)
      }
    }
  return found
}

export function useCompare(items: Item[]) {
  const [page, setPage] = useState(0)
  const [diffs, setDiffs] = useState<PageDiff[] | null>(null)
  const [a, b] = items
  const ready = a?.state === 'ready' && b?.state === 'ready'
  const total = ready ? Math.max(a.pageCount, b.pageCount) : 0
  useEffect(() => {
    setDiffs(null)
    setPage(0)
    if (!ready) return
    let live = true
    ;(async () => {
      const [da, db] = await Promise.all([openDoc(a), openDoc(b)])
      const out: PageDiff[] = []
      for (let p = 0; p < total && live; p++) {
        const [ta, tb] = await Promise.all([da, db].map(async (d) => (p < d.numPages ? (await readLines(d, p)).map((l) => l.text).join('\n') : '')))
        out.push({ page: p, ...diffText(ta, tb) })
      }
      if (live) setDiffs(out)
    })().catch(() => live && setDiffs([]))
    return () => {
      live = false
    }
  }, [a, b, ready, total])
  return { page, setPage, diffs, total, ready }
}

export function Compare({ items, state, onAdd }: { items: Item[]; state: ReturnType<typeof useCompare>; onAdd: () => void }) {
  const [a, b] = items
  const left = useRef<HTMLDivElement>(null)
  const right = useRef<HTMLDivElement>(null)
  const [tiles, setTiles] = useState<number | null>(null)
  const { page, setPage, total, ready } = state

  useEffect(() => {
    if (!ready) return
    let live = true
    ;(async () => {
      const draw = async (item: Item) => {
        if (page >= item.pageCount) return null
        const doc = await openDoc(item)
        const width = (await doc.getPage(page + 1)).getViewport({ scale: 1 }).width
        return renderPage(doc, page, 1000 / width)
      }
      const [x, y] = await Promise.all([draw(a), draw(b)])
      if (!live) return
      setTiles(x && y ? tintDifferences(x, y) : null)
      left.current?.replaceChildren(...(x ? [x] : []))
      right.current?.replaceChildren(...(y ? [y] : []))
    })().catch(() => {})
    return () => {
      live = false
    }
  }, [a, b, page, ready])

  const side = (item: Item | undefined, label: string, ref: RefObject<HTMLDivElement | null>) => (
    <figure>
      <figcaption>
        <b>{label}</b> <span>{item?.name}</span>
      </figcaption>
      {item ? (
        <div className="compare-page" ref={ref}>
          {ready && page >= item.pageCount && <p>This version has no page {page + 1}</p>}
        </div>
      ) : (
        <button className="compare-add" onClick={onAdd}>
          <FilePlus size={32} strokeWidth={1.6} />
          Add the newer version
        </button>
      )}
    </figure>
  )
  return (
    <div className="compare">
      <div className="bar">
        <span className="legend">
          <i style={{ background: 'rgb(255 122 90 / .5)' }} /> Before <i style={{ background: 'rgb(60 190 120 / .5)' }} /> After
        </span>
        <span role="status">{tiles === 0 && 'These two pages look identical'}</span>
        {total > 1 && (
          <span className="bar-end">
            <button className="icon-btn" disabled={!page} onClick={() => setPage(page - 1)} aria-label="Previous page">
              <ChevronLeft size={20} />
            </button>
            Page {page + 1} of {total}
            <button className="icon-btn" disabled={page >= total - 1} onClick={() => setPage(page + 1)} aria-label="Next page">
              <ChevronRight size={20} />
            </button>
          </span>
        )}
      </div>
      <div className="compare-grid">
        {side(a, 'Before', left)}
        {side(b, 'After', right)}
      </div>
    </div>
  )
}

export function ComparePanel({ state }: { state: ReturnType<typeof useCompare> }) {
  const { diffs, page, setPage, ready } = state
  if (!ready) return <p className="muted">Add two PDFs to see what changed.</p>
  if (!diffs) return <p className="muted">Comparing the text…</p>
  const total = diffs.reduce((n, d) => n + d.changes, 0)
  const here = diffs[page]
  return (
    <>
      <p className="compare-total">
        <b className="display">{total}</b> text {total === 1 ? 'change' : 'changes'}
      </p>
      {total > 0 && (
        <div className="compare-pages">
          {diffs.filter((d) => d.changes).map((d) => (
            <button key={d.page} aria-pressed={d.page === page} onClick={() => setPage(d.page)}>
              Page {d.page + 1}: {d.changes}
            </button>
          ))}
        </div>
      )}
      {here && here.changes > 0 ? (
        <ul className="diff">
          {here.parts.map((p, i) => p.kind !== 'same' && p.text.trim() && (
            <li key={i} data-kind={p.kind}>
              <span className="sr">{p.kind}: </span>
              {p.text.trim()}
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">No text changes on this page. Tinted areas on the pages show any visual difference.</p>
      )}
    </>
  )
}
