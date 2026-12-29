import { Search } from 'lucide-react'
import { useMemo, useState, type CSSProperties } from 'react'
import { formatById, groups, type Format } from '../data/formats'
import { stockFor } from '../data/stocks'
import { Dialog } from './Dialog'

const matches = (f: Format, words: string[]) => {
  const text = `${f.name} ${f.id} ${f.what} ${f.ext.join(' ')} ${f.words ?? ''}`.toLowerCase()
  return words.every((w) => text.includes(w.replace(/^\./, '')))
}

/** Every format in a list, in its paper colour, by kind and searchable. */
export function FormatPicker({ title, ids, value, extra = [], onPick, onClose }: { title: string; ids: string[]; value?: string; extra?: Format[]; onPick: (id: string) => void; onClose: () => void }) {
  const [query, setQuery] = useState('')
  const shown = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    const all = [...extra, ...ids.map((id) => formatById.get(id)!)]
    const good = all.filter((f) => matches(f, words))
    // What someone types is most often a file ending.
    return words.length ? good.sort((a, b) => Number(b.ext.includes(words[0]) || b.id === words[0]) - Number(a.ext.includes(words[0]) || a.id === words[0])) : good
  }, [query, ids, extra])
  const pick = (id: string) => {
    onPick(id)
    onClose()
  }
  const tab = (f: Format) => (
    <li key={f.id}>
      <button className="fmt" aria-pressed={f.id === value} style={{ '--stock': stockFor(f.id) } as CSSProperties} onClick={() => pick(f.id)}>
        <b>{f.name}</b>
        <small>{f.what}</small>
      </button>
    </li>
  )
  return (
    <Dialog title={title} onClose={onClose} className="fmts">
      <label className="search">
        <Search size={20} aria-hidden="true" />
        <span className="sr">Search formats</span>
        <input type="search" value={query} placeholder="Search, for example heic or ringtone" onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && query && shown[0] && pick(shown[0].id)} />
      </label>
      <div className="fmts-list">
        {query
          ? <ul>{shown.map(tab)}</ul>
          : groups.filter((g) => shown.some((f) => f.group === g.id)).map((g) => (
              <section key={g.id}>
                <h3>{g.name}</h3>
                <ul>{shown.filter((f) => f.group === g.id).map(tab)}</ul>
              </section>
            ))}
        {!shown.length && <p className="muted">Nothing here matches “{query}”.</p>}
      </div>
    </Dialog>
  )
}
