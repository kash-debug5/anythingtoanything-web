import { ArrowLeftRight, Search } from 'lucide-react'
import { useMemo, useState, type CSSProperties } from 'react'
import { canConvert, formatById, formats, nameOf, pairOf, slugOf } from '../data/formats'
import { pairName } from '../data/pairs'
import { stockFor } from '../data/stocks'
import { toolFor, tools, type Tool } from '../data/tools'
import { navigate } from '../lib/router'
import { giveFiles } from '../lib/store'
import { pairStyle } from './ConvertPick'
import { Dialog } from './Dialog'
import { stockStyle } from './ToolCard'
import { ToolIcon } from './ToolIcon'

export function searchTools(query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const scored = tools.map((t) => {
    const name = t.name.toLowerCase()
    const all = `${name} ${t.words ?? ''} ${t.blurb.toLowerCase()}`
    if (!words.every((w) => all.includes(w))) return [t, -1] as const
    return [t, words.reduce((n, w) => n + (name.startsWith(w) ? 4 : name.includes(w) ? 3 : t.words?.includes(w) ? 2 : 1), 0)] as const
  })
  return scored.filter(([, n]) => n >= 0).sort((a, b) => b[1] - a[1]).map(([t]) => t)
}

/** Conversions that fit the words, such as "heic" or "video to mp3". */
export function searchPairs(query: string) {
  const words = query.toLowerCase().split(/[\s.>]+/).filter((w) => w && !/^(to|into|convert|converter|file|files|a|an)$/.test(w))
  if (!words.length) return []
  const about = (id: string) => {
    const f = formatById.get(id)!
    return `${f.id} ${f.name} ${f.ext.join(' ')} ${f.words ?? ''}`.toLowerCase()
  }
  const hits = (id: string, w: string) => about(id).split(' ').some((x) => x.startsWith(w))
  const found = [...pairOf].filter(([, [a, b]]) => (words.length > 1 ? hits(a, words[0]) && words.slice(1).every((w) => hits(b, w) || hits(a, w)) : hits(a, words[0]) || hits(b, words[0])))
  const first = (id: string) => Number(formatById.get(id)!.ext.includes(words[0]) || id === words[0])
  return found.sort((x, y) => first(y[1][0]) - first(x[1][0])).map(([slug]) => slug).slice(0, 6)
}

type Hit = { id: string; tool?: Tool; name: string; blurb: string; stock: CSSProperties; go: string; to?: string; from?: string }
/** Any two types someone names, also when the pair has no page of its own. */
function exactPair(query: string): Hit | null {
  const m = /^\s*(?:convert\s+)?\.?([\w.]+)\s*(?:to|into|>|2)\s*\.?([\w.]+)\s*$/i.exec(query)
  if (!m) return null
  const find = (w: string) => formats.find((f) => f.ext.includes(w.toLowerCase()) || f.name.toLowerCase() === w.toLowerCase())?.id
  const [a, b] = [find(m[1]), find(m[2])]
  if (!a || !b || !canConvert(a, b) || pairOf.has(slugOf(a, b)) || toolFor.has(`${a}>${b}`)) return null
  return { id: 'pair', name: `${nameOf(a)} to ${nameOf(b)}`, blurb: 'Convert this type of file.', stock: { '--stock': stockFor(b) } as CSSProperties, go: 'convert', from: a, to: b }
}

export function Finder({ onClose }: { onClose: () => void }) {
  const [query, setQuery] = useState('')
  const [at, setAt] = useState(0)
  const found = useMemo<Hit[]>(() => {
    const exact = exactPair(query)
    const pairs = searchPairs(query).map((slug): Hit => ({ id: slug, name: pairName(slug), blurb: 'Convert this type of file.', stock: pairStyle(...pairOf.get(slug)!), go: slug }))
    const any: Hit = { id: 'convert', name: 'Convert any file', blurb: `${formats.length} kinds of file, in and out.`, stock: { '--stock': 'var(--lilac)' } as CSSProperties, go: 'convert' }
    const jobs = searchTools(query).map((tool): Hit => ({ id: tool.id, tool, name: tool.name, blurb: tool.blurb, stock: stockStyle(tool), go: tool.id }))
    return [...(exact ? [exact] : []), ...jobs.filter((j) => query && j.name.toLowerCase().includes(query.toLowerCase().trim())), ...pairs, ...(!query.trim() || 'convert any file format'.includes(query.toLowerCase().trim()) || pairs.length ? [any] : []), ...jobs].filter((h, i, all) => all.findIndex((x) => x.id === h.id) === i)
  }, [query])
  const go = (hit: Hit) => {
    onClose()
    if (hit.from) giveFiles([], { from: hit.from, to: hit.to })
    navigate(hit.go)
  }
  return (
    <Dialog title="Find a tool" onClose={onClose} className="finder">
      <label className="search">
        <Search size={20} aria-hidden="true" />
        <span className="sr">Search tools</span>
        <input
          value={query}
          placeholder="Try heic to jpg, combine or password"
          role="combobox"
          aria-expanded="true"
          aria-controls="finder-list"
          aria-activedescendant={found[at] && `find-${found[at].id}`}
          onChange={(e) => {
            setQuery(e.target.value)
            setAt(0)
          }}
          onKeyDown={(e) => {
            const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
            if (step && found.length) {
              e.preventDefault()
              const next = (at + step + found.length) % found.length
              setAt(next)
              document.getElementById(`find-${found[next].id}`)?.scrollIntoView({ block: 'nearest' })
            }
            if (e.key === 'Enter' && found[at]) go(found[at])
          }}
        />
      </label>
      <ul id="finder-list" role="listbox" aria-label="Tools" className="finder-list">
        {found.map((t, i) => (
          <li key={t.id} id={`find-${t.id}`} role="option" aria-selected={i === at} style={t.stock} onPointerMove={() => i !== at && setAt(i)} onClick={() => go(t)}>
            {t.tool ? <ToolIcon tool={t.tool} size={36} /> : <i className="swap-dot" aria-hidden="true"><ArrowLeftRight size={18} /></i>}
            <span>
              <b>{t.name}</b>
              <small>{t.blurb}</small>
            </span>
          </li>
        ))}
      </ul>
      {!found.length && <p className="muted">Nothing matches “{query}”. Try a file type, such as Word, HEIC or MP3.</p>}
    </Dialog>
  )
}
