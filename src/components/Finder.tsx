import { Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { tools } from '../data/tools'
import { navigate } from '../lib/router'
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

export function Finder({ onClose }: { onClose: () => void }) {
  const [query, setQuery] = useState('')
  const [at, setAt] = useState(0)
  const found = useMemo(() => searchTools(query), [query])
  const go = (id: string) => {
    onClose()
    navigate(id)
  }
  return (
    <Dialog title="Find a tool" onClose={onClose} className="finder">
      <label className="search">
        <Search size={20} aria-hidden="true" />
        <span className="sr">Search tools</span>
        <input
          value={query}
          placeholder="Try combine, docx or password"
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
            if (e.key === 'Enter' && found[at]) go(found[at].id)
          }}
        />
      </label>
      <ul id="finder-list" role="listbox" aria-label="Tools" className="finder-list">
        {found.map((t, i) => (
          <li key={t.id} id={`find-${t.id}`} role="option" aria-selected={i === at} style={stockStyle(t)} onPointerMove={() => i !== at && setAt(i)} onClick={() => go(t.id)}>
            <ToolIcon tool={t} size={36} />
            <span>
              <b>{t.name}</b>
              <small>{t.blurb}</small>
            </span>
          </li>
        ))}
      </ul>
      {!found.length && <p className="muted">No tool matches “{query}”. Try a file type, such as Word or JPG.</p>}
    </Dialog>
  )
}
