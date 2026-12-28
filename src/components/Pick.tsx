import { FlaskConical, Plus } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'
import { guides } from '../data/guides'
import { acceptAttr, kindName, toolById, tools, type Tool } from '../data/tools'
import { Link } from './Link'
import { stockStyle, ToolCard } from './ToolCard'
import { ToolIcon } from './ToolIcon'

/**
 * The first screen of a tool. It is also what gets written into the page at build time, so the
 * file button is a native input that works before the scripts have loaded.
 */
export function Pick({ tool, onFiles, onSample, sampling, pending, guide = true, children }: { tool: Tool; onFiles?: (files: File[]) => void; onSample?: () => void; sampling?: boolean; pending?: boolean; guide?: boolean; children?: ReactNode }) {
  const input = useRef<HTMLInputElement>(null)
  const many = tool.workspace === 'compare' || Boolean(tool.multiple)
  const [one, several] = kindName[tool.accept]

  const take = () => {
    const files = [...(input.current?.files ?? [])]
    if (!files.length || !onFiles) return
    input.current!.value = ''
    onFiles(files)
  }
  // Files picked before the scripts were ready.
  useEffect(take, [])

  return (
    <>
      <section className="pick" style={stockStyle(tool)}>
        {children}
        <ToolIcon tool={tool} size={88} />
        <h1 className="display">{tool.name}</h1>
        <p>{tool.blurb}</p>
        <div className="pick-go">
          <label className="btn btn-main btn-big pick-file">
            <Plus size={24} aria-hidden="true" /> Choose {many ? several : `${/^([AEIOU]|HTML)/i.test(one) ? 'an' : 'a'} ${one}`}
            <input ref={input} type="file" disabled={pending} accept={acceptAttr[tool.accept]} multiple={many} capture={tool.id === 'scan-to-pdf' ? 'environment' : undefined} onChange={take} />
          </label>
        </div>
        <p className="pick-or">or drop {many ? 'them' : 'it'} anywhere on this page</p>
        <button className="btn btn-bare" disabled={sampling || pending} onClick={onSample}>
          <FlaskConical size={18} aria-hidden="true" /> {sampling ? 'Making a sample' : 'Try it with a sample'}
        </button>
      </section>
      {guide && guides[tool.id] && <ToolGuide tool={tool} />}
    </>
  )
}

const named = new Map(tools.filter((t) => t.name.includes('PDF')).map((t) => [t.name, t.id]))
const names = new RegExp(`(${[...named.keys()].sort((a, b) => b.length - a.length).map((n) => n.replace('/', '\\/')).join('|')})(?!\\w)`)

/** Turns the names of other tools into links. */
const linked = (text: string, self: Tool) =>
  text.split(names).map((part, i) => {
    const id = named.get(part)
    return id && id !== self.id ? <Link key={i} to={id}>{part}</Link> : part
  })

function ToolGuide({ tool }: { tool: Tool }) {
  const { title, steps, questions } = guides[tool.id]
  const next = tool.next.map((id) => toolById.get(id)!)
  const related = (next.length > 1 ? next : [...next, ...tools.filter((t) => t.category === tool.category && t !== tool && !next.includes(t))]).slice(0, 4)
  return (
    <div className="guide" style={stockStyle(tool)}>
      <section className="wrap guide-how" aria-labelledby="how">
        <h2 id="how" className="display">{title}</h2>
        <ol>
          {steps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
      </section>
      <section className="wrap guide-ask" aria-labelledby="ask">
        <h2 id="ask" className="display">Good to know</h2>
        <dl>
          {questions.map(([q, a]) => (
            <div key={q}>
              <dt>{q}</dt>
              <dd>{linked(a, tool)}</dd>
            </div>
          ))}
          {!tool.preview && (
            <div>
              <dt>Is my file uploaded?</dt>
              <dd>No. The work happens in this browser tab, and the result is saved straight to your device.</dd>
            </div>
          )}
        </dl>
      </section>
      <section className="wrap" aria-labelledby="next">
        <h2 id="next" className="display">{next.length > 1 ? 'Often used next' : 'Related tools'}</h2>
        <div className="grid">
          {related.map((t) => (
            <ToolCard key={t.id} tool={t} />
          ))}
        </div>
      </section>
    </div>
  )
}
