import { useEffect, useRef, useState } from 'react'
import { openDoc, renderPage } from '../../lib/pdfjs'
import type { Item } from '../../types'

type Values = Record<string, string | boolean>
interface Widget {
  id: string
  name: string
  type: 'text' | 'check' | 'radio' | 'choice'
  value: string
  box: [number, number, number, number]
  multiline: boolean
  options: { exportValue: string; displayValue: string }[]
  fontSize: number
}

async function widgetsOn(item: Item, index: number) {
  const page = await (await openDoc(item)).getPage(index + 1)
  const v = page.getViewport({ scale: 1 })
  const out: Widget[] = []
  const start: Values = {}
  for (const a of await page.getAnnotations()) {
    if (a.subtype !== 'Widget' || !a.fieldName || a.readOnly || a.pushButton) continue
    const type = a.fieldType === 'Tx' ? 'text' : a.fieldType === 'Ch' ? 'choice' : a.checkBox ? 'check' : a.radioButton ? 'radio' : null
    if (!type) continue
    const [x1, y1] = v.convertToViewportPoint(a.rect[0], a.rect[1])
    const [x2, y2] = v.convertToViewportPoint(a.rect[2], a.rect[3])
    const current = Array.isArray(a.fieldValue) ? a.fieldValue[0] : a.fieldValue
    out.push({
      id: a.id,
      name: a.fieldName,
      type,
      value: type === 'radio' ? String(a.buttonValue) : String(a.exportValue ?? ''),
      box: [Math.min(x1, x2) / v.width, Math.min(y1, y2) / v.height, Math.abs(x2 - x1) / v.width, Math.abs(y2 - y1) / v.height],
      multiline: Boolean(a.multiLine),
      options: a.options ?? [],
      fontSize: a.defaultAppearanceData?.fontSize || 0,
    })
    if (type === 'check') start[a.fieldName] = Boolean(current && current !== 'Off')
    else start[a.fieldName] = current && current !== 'Off' ? String(current) : ''
  }
  return { widgets: out, start, width: v.width, height: v.height }
}

function FormPage({ item, index, values, onSeen, onChange }: { item: Item; index: number; values: Values; onSeen: (v: Values) => void; onChange: (name: string, v: string | boolean) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLDivElement>(null)
  const [page, setPage] = useState<Awaited<ReturnType<typeof widgetsOn>> | null>(null)
  const seen = useRef(onSeen)
  seen.current = onSeen

  useEffect(() => {
    let live = true
    widgetsOn(item, index).then((p) => {
      if (!live) return
      setPage(p)
      seen.current(p.start)
    }, () => {})
    return () => {
      live = false
    }
  }, [item, index])
  useEffect(() => {
    if (!page) return
    let live = true
    const watch = new IntersectionObserver(
      async ([e]) => {
        if (!e.isIntersecting) return
        watch.disconnect()
        const drawn = await renderPage(await openDoc(item), index, (box.current!.clientWidth / page.width) * Math.min(2, devicePixelRatio), false)
        if (live) canvas.current?.replaceChildren(drawn)
      },
      { rootMargin: '400px' },
    )
    watch.observe(box.current!)
    return () => {
      live = false
      watch.disconnect()
    }
  }, [page, item, index])

  return (
    <div className="form-page" ref={box} style={{ aspectRatio: page ? `${page.width} / ${page.height}` : '0.707' }}>
      <div className="stage-canvas" ref={canvas} />
      {page?.widgets.map((w) => {
        const style = { left: `${w.box[0] * 100}%`, top: `${w.box[1] * 100}%`, width: `${w.box[2] * 100}%`, height: `${w.box[3] * 100}%`, fontSize: `${((w.fontSize || Math.min(12, w.box[3] * page.height * 0.62)) / page.width) * 100}cqw` }
        const value = values[w.name]
        if (w.type === 'check') return <input key={w.id} style={style} type="checkbox" aria-label={w.name} checked={Boolean(value)} onChange={(e) => onChange(w.name, e.target.checked)} />
        if (w.type === 'radio') return <input key={w.id} style={style} type="radio" name={w.name} aria-label={`${w.name}: ${w.value}`} checked={value === w.value} onChange={() => onChange(w.name, w.value)} />
        if (w.type === 'choice')
          return (
            <select key={w.id} style={style} aria-label={w.name} value={String(value ?? '')} onChange={(e) => onChange(w.name, e.target.value)}>
              <option value="" />
              {w.options.map((o) => (
                <option key={o.exportValue} value={o.exportValue}>
                  {o.displayValue}
                </option>
              ))}
            </select>
          )
        const Tag = w.multiline ? 'textarea' : 'input'
        return <Tag key={w.id} style={style} aria-label={w.name} value={String(value ?? '')} onChange={(e) => onChange(w.name, e.target.value)} />
      })}
    </div>
  )
}

export function Forms({ item, values, onValues }: { item: Item; values: Values; onValues: (f: (v: Values) => Values) => void }) {
  const [read, setRead] = useState(0)
  const total = Object.keys(values).length
  return (
    <div className="forms-area">
      {read >= item.pageCount && !total && <p className="notice">This PDF has no fillable fields. Use Edit PDF to type anywhere on the page instead.</p>}
      {Array.from({ length: item.pageCount }, (_, i) => (
        <FormPage
          key={i}
          item={item}
          index={i}
          values={values}
          onSeen={(start) => {
            setRead((n) => n + 1)
            onValues((v) => ({ ...start, ...v }))
          }}
          onChange={(name, value) => onValues((v) => ({ ...v, [name]: value }))}
        />
      ))}
    </div>
  )
}
