import { DndContext, closestCenter } from '@dnd-kit/core'
import { SortableContext, arrayMove, rectSortingStrategy, useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Check, FilePlus, Redo2, RotateCw, Trash2, Undo2, X } from 'lucide-react'
import { useRef, type CSSProperties } from 'react'
import type { Tool } from '../../data/tools'
import { uid } from '../../lib/format'
import { chunks, formatPages, parsePages, rangeIndexes } from '../../lib/ranges'
import type { useUndo } from '../../lib/useUndo'
import type { Item, Options, PageRef, Range } from '../../types'
import { rangeStocks } from '../OptionsPanel'
import { Thumb } from '../Thumb'
import { useSortSensors } from './Files'

/** Page grid for split, remove and extract. Selection lives in options.pages as text. */
export function Pages({ tool, item, options, onPages }: { tool: Tool; item: Item; options: Options; onPages: (text: string) => void }) {
  const last = useRef(-1)
  const all = Array.from({ length: item.pageCount }, (_, i) => i)

  if (tool.id === 'split-pdf') {
    const ranges = options.mode === 'every' ? chunks(item.pageCount, Number(options.every) || 1) : (options.ranges as Range[])
    return (
      <div className="split-area">
        {ranges.map((r, n) => {
          const pages = rangeIndexes(r, item.pageCount)
          return (
            <section key={n} className="split-group" style={{ '--stock': rangeStocks[n % rangeStocks.length] } as CSSProperties}>
              <h3>{options.merge && options.mode === 'ranges' ? `Range ${n + 1}` : `File ${n + 1}`}</h3>
              <ul className="pages">
                {(pages.length > 6 ? [...pages.slice(0, 3), -1, ...pages.slice(-2)] : pages).map((i) =>
                  i < 0 ? (
                    <li key="more" className="page-gap">
                      {pages.length - 5} more
                    </li>
                  ) : (
                    <li key={i} className="page">
                      <Thumb item={item} index={i} />
                      <span>{i + 1}</span>
                    </li>
                  ),
                )}
              </ul>
              {!pages.length && <p>No pages in this range</p>}
            </section>
          )
        })}
      </div>
    )
  }

  const chosen = new Set(parsePages(String(options.pages), item.pageCount))
  const removing = tool.id === 'remove-pages'
  const toggle = (i: number, shift: boolean) => {
    const on = !chosen.has(i)
    const from = shift && last.current >= 0 ? last.current : i
    for (let n = Math.min(from, i); n <= Math.max(from, i); n++) {
      if (on) chosen.add(n)
      else chosen.delete(n)
    }
    last.current = i
    onPages(formatPages(chosen))
  }
  return (
    <div className="pages-area">
      <div className="bar">
        <button className="btn btn-quiet" onClick={() => onPages(formatPages(all))}>Select all</button>
        <button className="btn btn-quiet" onClick={() => onPages(formatPages(all.filter((i) => i % 2 === 0)))}>Odd</button>
        <button className="btn btn-quiet" onClick={() => onPages(formatPages(all.filter((i) => i % 2 === 1)))}>Even</button>
        <button className="btn btn-quiet" disabled={!chosen.size} onClick={() => onPages('')}>Clear</button>
      </div>
      <ul className="pages">
        {all.map((i) => (
          <li key={i} className="page">
            <button className="page-pick" aria-pressed={chosen.has(i)} data-removing={removing || undefined} aria-label={`Page ${i + 1}`} onClick={(e) => toggle(i, e.shiftKey)}>
              <Thumb item={item} index={i} />
              <i>{chosen.has(i) && (removing ? <X size={18} strokeWidth={3} /> : <Check size={18} strokeWidth={3} />)}</i>
            </button>
            <span>{i + 1}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function SortPage({ page, n, item, onTurn, onRemove }: { page: PageRef; n: number; item?: Item; onTurn: () => void; onRemove: () => void }) {
  const sort = useSortable({ id: page.id })
  return (
    <li ref={sort.setNodeRef} className="page" data-dragging={sort.isDragging || undefined} style={{ transform: CSS.Transform.toString(sort.transform), transition: sort.transition }}>
      <div className="file-grab" {...sort.attributes} {...sort.listeners} aria-label={`Move page ${n}`} aria-describedby={undefined}>
        {item ? <Thumb item={item} index={page.index} rotation={page.rotation} /> : <div className="thumb"><div className="thumb-blank paper" /></div>}
      </div>
      <div className="file-tools">
        <button className="icon-btn" onClick={onTurn} aria-label={`Turn page ${n}`}>
          <RotateCw size={18} />
        </button>
        <button className="icon-btn" onClick={onRemove} aria-label={`Delete page ${n}`}>
          <Trash2 size={18} />
        </button>
      </div>
      <span>{item ? n : `${n}, blank`}</span>
    </li>
  )
}

export function Organize({ items, pages }: { items: Item[]; pages: ReturnType<typeof useUndo<PageRef[]>> }) {
  const sensors = useSortSensors()
  const byId = new Map(items.map((i) => [i.id, i]))
  const { now, change } = pages
  return (
    <div className="pages-area">
      <div className="bar">
        <button className="btn btn-quiet" onClick={() => change([...now, { id: uid(), itemId: null, index: 0, rotation: 0 }])}>
          <FilePlus size={18} /> Blank page
        </button>
        <button className="btn btn-quiet" onClick={() => change(now.map((p) => ({ ...p, rotation: p.rotation + 90 })))}>
          <RotateCw size={18} /> Turn all
        </button>
        <button className="btn btn-quiet" onClick={() => change([...now].reverse())}>Reverse</button>
        <span className="bar-end">
          <button className="icon-btn" disabled={!pages.canUndo} onClick={pages.undo} aria-label="Undo">
            <Undo2 size={20} />
          </button>
          <button className="icon-btn" disabled={!pages.canRedo} onClick={pages.redo} aria-label="Redo">
            <Redo2 size={20} />
          </button>
        </span>
      </div>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={({ active, over }) => over && active.id !== over.id && change(arrayMove(now, now.findIndex((p) => p.id === active.id), now.findIndex((p) => p.id === over.id)))}
      >
        <SortableContext items={now} strategy={rectSortingStrategy}>
          <ul className="pages">
            {now.map((p, i) => (
              <SortPage
                key={p.id}
                page={p}
                n={i + 1}
                item={p.itemId ? byId.get(p.itemId) : undefined}
                onTurn={() => change(now.map((q) => (q.id === p.id ? { ...q, rotation: q.rotation + 90 } : q)))}
                onRemove={() => change(now.filter((q) => q.id !== p.id))}
              />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
    </div>
  )
}
