import { ArrowLeftRight, ChevronDown, Plus } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { article, canConvert, formatById, formats, likely, nameOf, targetsFor, type Format } from '../data/formats'
import { fileWord } from '../data/pairs'
import { stocksFor } from '../data/stocks'
import { acceptAttr, kindOf, toolById, toolFor } from '../data/tools'
import { navigate } from '../lib/router'
import { giveFiles } from '../lib/store'
import { acceptFor } from './ConvertPick'
import { FormatPicker } from './FormatPicker'
import { FormatSheet } from './FormatSheet'

/* Two entries that are not file types: a sheet of paper in front of the camera, and the archive kind of PDF. */
const paper: Format = { id: 'paper', name: 'Paper', what: 'Photograph it with your camera', group: 'document', ext: [], words: 'scan camera scanner' }
const pdfa: Format = { id: 'pdfa', name: 'PDF/A', what: 'PDF for long-term storage', group: 'pdf', ext: [], words: 'archive iso' }
const name = (id: string) => (id === 'paper' ? paper.name : id === 'pdfa' ? pdfa.name : nameOf(id))
const word = (id: string) => (id === 'paper' ? 'photo' : fileWord(formatById.get(id)!))
const from = formats.map((f) => f.id)
const intoOf = (id: string) => (id === 'paper' ? ['pdf'] : targetsFor(id))

/** Short words stretch and long words condense, so every format fills about the same space. */
const widths: Record<string, number> = { PDF: 150, JPG: 150, Word: 112, Text: 128, Markdown: 56, Excel: 108, Paper: 100, 'PDF/A': 104, PowerPoint: 50 }
const style = (text: string) => ({ fontStretch: `${widths[text] ?? Math.round(Math.min(150, Math.max(50, 440 / text.length)))}%`, '--long': Math.min(1, 10 / text.length) }) as CSSProperties

const tour: [string, string][] = [['pdf', 'docx'], ['heic', 'jpg'], ['mp4', 'mp3'], ['png', 'svg'], ['paper', 'pdf'], ['xlsx', 'json'], ['epub', 'pdf'], ['rar', 'zip'], ['pdf', 'pptx']]

function Word({ label, value, single, onOpen }: { label: string; value: string; single?: boolean; onOpen: () => void }) {
  return (
    <button className="cv-word" onClick={onOpen} disabled={single} aria-haspopup="dialog" aria-label={`${label === 'Turn' ? 'Convert from' : 'Convert to'}: ${name(value)}`}>
      <span className="cv-small">{label}</span>
      <span className="cv-big display" style={style(name(value))}>
        {name(value)}
      </span>
      <ChevronDown className="cv-chev" data-off={single || undefined} aria-hidden="true" />
    </button>
  )
}

export function Converter() {
  const [[a, b], setPair] = useState(tour[0])
  const [touched, setTouched] = useState(false)
  const [picking, setPicking] = useState<'from' | 'to' | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const sheet = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (touched || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let n = 0
    const timer = setInterval(() => !document.hidden && setPair(tour[++n % tour.length]), 3600)
    return () => clearInterval(timer)
  }, [touched])

  const pick = (x: string, y: string) => {
    setTouched(true)
    setPair([x, intoOf(x).includes(y) || (x === 'pdf' && y === 'pdfa') ? y : x === 'paper' ? 'pdf' : likely(x)])
  }

  const tool = toolById.get(toolFor.get(`${a}>${b}`) ?? '')
  const canSwap = a !== 'paper' && b !== 'pdfa' && canConvert(b, a)
  const choose = word(a)

  const slide = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const down = getComputedStyle(e.currentTarget).getPropertyValue('--axis').trim() === 'y'
    const at = down ? (e.clientY - box.top) / box.height : (e.clientX - box.left) / box.width
    sheet.current?.style.setProperty('--seam', `${Math.round(Math.min(1, Math.max(0, at)) * 100)}%`)
    sheet.current?.classList.add('held')
  }
  const release = () => {
    sheet.current?.style.removeProperty('--seam')
    sheet.current?.classList.remove('held')
  }
  const [one, two] = a === 'paper' ? ['var(--aqua)', 'var(--pink)'] : stocksFor(a, b)

  return (
    <section className="cv" style={{ '--from': one, '--to': two } as CSSProperties} onPointerDown={() => setTouched(true)} onFocus={() => setTouched(true)}>
      <h1 className="cv-title">Turn anything into anything</h1>
      <div className="cv-stage">
        <Word label="Turn" value={a} onOpen={() => setPicking('from')} />
        <div className="cv-sheet" ref={sheet} onPointerMove={slide} onPointerLeave={release} onPointerUp={release} onPointerCancel={release}>
          <div className="cv-faces" key={a + b} aria-hidden="true">
            <FormatSheet format={a} side="from" />
            <FormatSheet format={b} side="to" />
          </div>
        </div>
        <Word label="into" value={b} single={a === 'paper'} onOpen={() => setPicking('to')} />
      </div>
      <div className="cv-go">
        <button className="btn btn-main btn-big" onClick={() => input.current?.click()}>
          <Plus size={24} aria-hidden="true" />
          Choose {article(choose)} {/ /.test(choose) || /photo|notebook/.test(choose) ? choose : `${choose} file`}
        </button>
        <button className="cv-swap" disabled={!canSwap} onClick={() => pick(b, a)} aria-label={`Swap: turn ${name(b)} into ${name(a)}`}>
          <ArrowLeftRight size={24} />
        </button>
        <input
          ref={input}
          type="file"
          hidden
          accept={tool ? acceptAttr[tool.accept] : acceptFor(a)}
          multiple
          onChange={(e) => {
            const files = [...(e.target.files ?? [])]
            if (!files.length) return
            if (tool && files.every((f) => kindOf(f) === tool.accept)) {
              giveFiles(files)
              navigate(tool.id)
            } else {
              giveFiles(files, { to: b === 'pdfa' ? 'pdf' : b })
              navigate('convert')
            }
          }}
        />
      </div>
      <p className="cv-note">Or drop any file on this page. Everything runs in your browser, so files stay on your device.</p>
      {picking === 'from' && <FormatPicker title="Turn what?" ids={from} extra={[paper]} value={a} onPick={(id) => pick(id, b)} onClose={() => setPicking(null)} />}
      {picking === 'to' && <FormatPicker title={`Turn ${name(a)} into`} ids={intoOf(a)} extra={a === 'pdf' ? [pdfa] : []} value={b} onPick={(id) => pick(a, id)} onClose={() => setPicking(null)} />}
    </section>
  )
}
