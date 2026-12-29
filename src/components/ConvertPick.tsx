import { FlaskConical, Plus } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { formatById, formats, groups, nameOf, pairOf, targetsFor, type Format } from '../data/formats'
import { aboutFormat, convertGuide, fileWord, pairName, pairPage } from '../data/pairs'
import { stockFor, stocksFor } from '../data/stocks'
import { Dialog } from './Dialog'
import { FormatSheet } from './FormatSheet'
import { Link } from './Link'

/** What the file dialog should offer for a type. */
export function acceptFor(id: string | undefined): string | undefined {
  const f = id && formatById.get(id)
  if (!f) return undefined
  const own = f.ext.filter((e) => !e.includes('.')).map((e) => `.${e}`)
  return [...(/^(image|video|audio)$/.test(f.group) ? [`${f.group}/*`] : []), ...own].join()
}

export const pairStyle = (from: string, to: string) => {
  const [a, b] = stocksFor(from, to)
  return { '--from': a, '--to': b, '--stock': b } as CSSProperties
}

export function PairLink({ slug, onClick }: { slug: string; onClick?: () => void }) {
  return (
    <Link to={slug} className="pair" style={pairStyle(...pairOf.get(slug)!)} onClick={onClick}>
      {pairName(slug)}
    </Link>
  )
}

/** First screen of the Convert pages. Also written into the page at build time, so it works without scripts being ready. */
export function ConvertPick({ pair, onFiles, onPreset, onSample, sampling, pending, children }: { pair?: [from: string, to: string]; onFiles?: (files: File[]) => void; onPreset?: (from: string, to: string) => void; onSample?: () => void; sampling?: boolean; pending?: boolean; children?: ReactNode }) {
  const input = useRef<HTMLInputElement>(null)
  const page = pair && pairPage(...pair)
  const take = () => {
    const files = [...(input.current?.files ?? [])]
    if (!files.length || !onFiles) return
    input.current!.value = ''
    onFiles(files)
  }
  useEffect(take, [])
  const word = pair && fileWord(formatById.get(pair[0])!)

  return (
    <>
      <section className="pick pick-pair" style={pair ? pairStyle(...pair) : ({ '--from': 'var(--lilac)', '--to': 'var(--canary)', '--stock': 'var(--canary)' } as CSSProperties)}>
        {children}
        <div className="pick-sheet" aria-hidden="true">
          <FormatSheet format={pair?.[0] ?? 'mp4'} side="from" />
          <FormatSheet format={pair?.[1] ?? 'pdf'} side="to" />
        </div>
        <h1 className="display">{page?.name ?? 'Convert anything'}</h1>
        <p>{page?.blurb ?? `Pictures, documents, video, music, books, data and more. ${formats.length} kinds of file go in, and ATA shows what each one can become.`}</p>
        <div className="pick-go">
          <label className="btn btn-main btn-big pick-file">
            <Plus size={24} aria-hidden="true" /> Choose {word ? (/ /.test(word) || word === 'notebook' ? `${word}s` : `${word} files`) : 'files'}
            <input ref={input} type="file" disabled={pending} accept={acceptFor(pair?.[0])} multiple onChange={take} />
          </label>
        </div>
        <p className="pick-or">or drop them anywhere on this page</p>
        {!pair && (
          <button className="btn btn-bare" disabled={sampling || pending} onClick={onSample}>
            <FlaskConical size={18} aria-hidden="true" /> {sampling ? 'Making a sample' : 'Try it with a sample'}
          </button>
        )}
      </section>
      <ConvertGuide pair={pair} onPreset={onPreset} />
    </>
  )
}

function ConvertGuide({ pair, onPreset }: { pair?: [string, string]; onPreset?: (from: string, to: string) => void }) {
  const { title, steps, questions } = pair ? pairPage(...pair) : convertGuide
  return (
    <div className="guide" style={pair ? pairStyle(...pair) : ({ '--stock': 'var(--canary)' } as CSSProperties)}>
      {!pair && <Wall onPreset={onPreset} />}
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
              <dd>{a}</dd>
            </div>
          ))}
          <div>
            <dt>Is my file uploaded?</dt>
            <dd>No. The work happens in this browser tab, and the result is saved straight to your device.</dd>
          </div>
        </dl>
      </section>
      <section className="wrap" aria-labelledby="more">
        <h2 id="more" className="display">{pair ? 'More like this' : 'Popular conversions'}</h2>
        <div className="pairs">
          {(pair ? pairPage(...pair).related : [...pairOf.keys()]).map((slug) => (
            <PairLink key={slug} slug={slug} />
          ))}
          {pair && <Link to="convert" className="pair pair-all">Any other format</Link>}
        </div>
      </section>
    </div>
  )
}

/** Every type, grouped, each opening a list of what it can become. */
function Wall({ onPreset }: { onPreset?: (from: string, to: string) => void }) {
  const [open, setOpen] = useState<Format | null>(null)
  return (
    <section className="wrap wall" aria-labelledby="wall">
      <h2 id="wall" className="display">Every format</h2>
      <p>Select one to see what it can become.</p>
      {groups.filter((g) => g.id !== 'other').map((g) => (
        <div key={g.id} className="wall-row">
          <h3>{g.name}</h3>
          <ul>
            {formats.filter((f) => f.group === g.id).map((f) => (
              <li key={f.id}>
                <button className="chip" style={{ '--stock': stockFor(f.id) } as CSSProperties} onClick={() => setOpen(f)}>
                  {f.name}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
      {open && (
        <Dialog title={`${open.name} can become`} onClose={() => setOpen(null)} className="fmts">
          <p className="muted">{aboutFormat(open.id)}</p>
          <ul className="becomes">
            {targetsFor(open.id).map((t) => (
              <li key={t}>
                <button
                  className="chip"
                  style={{ '--stock': stockFor(t) } as CSSProperties}
                  onClick={() => {
                    setOpen(null)
                    onPreset?.(open.id, t)
                  }}
                >
                  {nameOf(t)}
                </button>
              </li>
            ))}
          </ul>
        </Dialog>
      )}
    </section>
  )
}
