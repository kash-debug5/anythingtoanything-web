import { ArrowLeftRight, ChevronDown, Plus } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { formatStock } from '../data/stocks'
import { acceptAttr, conversions, kindName, toolById } from '../data/tools'
import { navigate } from '../lib/router'
import { giveFiles } from '../lib/store'
import { FormatSheet } from './FormatSheet'

const froms = [...new Set(conversions.map((c) => c[0]))]
const tosFor = (from: string) => conversions.filter((c) => c[0] === from).map((c) => c[1])

/** Short words stretch and long words condense, so every format fills about the same space. */
const widths: Record<string, number> = { PDF: 150, JPG: 150, Word: 112, Text: 128, Markdown: 56, HTML: 108, Excel: 108, Paper: 100, 'PDF/A': 104, PowerPoint: 50 }

const tour: [string, string][] = [['PDF', 'Word'], ['JPG', 'PDF'], ['PDF', 'Excel'], ['Paper', 'PDF'], ['PDF', 'Text'], ['PowerPoint', 'PDF']]

function Word({ label, value, options, onChange }: { label: string; value: string; options: string[]; onChange: (v: string) => void }) {
  return (
    <label className="cv-word">
      <span className="cv-small">{label}</span>
      <span className="cv-big display" style={{ fontStretch: `${widths[value]}%` }}>
        {value}
      </span>
      <ChevronDown className="cv-chev" data-off={options.length < 2 || undefined} aria-hidden="true" />
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={label === 'Turn' ? 'Convert from' : 'Convert to'}>
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </label>
  )
}

export function Converter() {
  const [[from, to], setPair] = useState(tour[0])
  const [touched, setTouched] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const sheet = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (touched || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let n = 0
    const timer = setInterval(() => !document.hidden && setPair(tour[++n % tour.length]), 3600)
    return () => clearInterval(timer)
  }, [touched])

  const pick = (f: string, t?: string) => {
    setTouched(true)
    const options = tosFor(f)
    setPair([f, t && options.includes(t) ? t : options[0]])
  }

  const tool = toolById.get(conversions.find((c) => c[0] === from && c[1] === to)![2])!
  const canSwap = conversions.some((c) => c[0] === to && c[1] === from)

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

  return (
    <section className="cv" style={{ '--from': formatStock[from], '--to': formatStock[to] } as CSSProperties} onPointerDown={() => setTouched(true)} onFocus={() => setTouched(true)}>
      <h1 className="cv-title">Turn anything into anything</h1>
      <div className="cv-stage">
        <Word label="Turn" value={from} options={froms} onChange={(v) => pick(v, to)} />
        <div className="cv-sheet" ref={sheet} onPointerMove={slide} onPointerLeave={release} onPointerUp={release} onPointerCancel={release}>
          <div className="cv-faces" key={from + to} aria-hidden="true">
            <FormatSheet format={from} side="from" />
            <FormatSheet format={to} side="to" />
          </div>
        </div>
        <Word label="into" value={to} options={tosFor(from)} onChange={(v) => pick(from, v)} />
      </div>
      <div className="cv-go">
        <button className="btn btn-main btn-big" onClick={() => input.current?.click()}>
          <Plus size={24} aria-hidden="true" />
          Choose {/^([aeiou]|HTML)/i.test(kindName[tool.accept][0]) ? 'an' : 'a'} {kindName[tool.accept][0]}
        </button>
        <button className="cv-swap" disabled={!canSwap} onClick={() => pick(to, from)} aria-label={`Swap: turn ${to} into ${from}`}>
          <ArrowLeftRight size={24} />
        </button>
        <input
          ref={input}
          type="file"
          hidden
          accept={acceptAttr[tool.accept]}
          multiple={tool.multiple}
          onChange={(e) => {
            if (!e.target.files?.length) return
            giveFiles([...e.target.files])
            navigate(tool.id)
          }}
        />
      </div>
      <p className="cv-note">Or drop any file on this page. Everything runs in your browser, so files stay on your device.</p>
    </section>
  )
}
