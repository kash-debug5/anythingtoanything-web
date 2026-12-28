import { CalendarDays, Copy, PenLine, Type } from 'lucide-react'
import { useState } from 'react'
import { SignatureDialog, type Signature } from '../SignatureDialog'
import type { Item, Mark } from '../../types'
import { uid } from '../../lib/format'
import type { Stage } from './useStage'

const swatches = ['#15173a', '#2233e6', '#b3202c', '#0d7a4c', '#ffffff']
const lights = ['#ffe45c', '#93e0b5', '#ffb0c4', '#9fd0ff', '#ffab7a']

export function StagePanel({ toolId, item, stage }: { toolId: string; item: Item; stage: Stage }) {
  const [signing, setSigning] = useState(false)
  const [signatures, setSignatures] = useState<Signature[]>([])
  const mark = stage.marks.now.find((m) => m.id === stage.selected)

  const place = (s: Signature) => {
    const w = 0.3
    stage.setTool('select')
    stage.add({ kind: 'image', src: s.src, x: 0.35, y: 0.62, w, h: (w * s.ratio * stage.size.w) / stage.size.h })
  }
  const write = (text: string) => {
    stage.setTool('select')
    stage.add({ kind: 'text', x: 0.38, y: 0.74, w: 0, h: 0, text, size: 14, color: stage.color })
  }
  const repeat = (m: Mark) => {
    const others = Array.from({ length: item.pageCount }, (_, p) => p).filter((p) => p !== m.page)
    stage.marks.change((all) => [...all, ...others.map((page) => ({ ...m, id: uid(), page }))])
  }

  if (toolId === 'crop-pdf') return null
  return (
    <>
      {toolId === 'sign-pdf' && (
        <div className="field sign-actions">
          <button className="btn btn-quiet" onClick={() => setSigning(true)}>
            <PenLine size={18} /> {signatures.length ? 'New signature' : 'Create signature'}
          </button>
          {signatures.map((s, i) => (
            <button key={i} className="sig-chip" onClick={() => place(s)} aria-label={`Place signature ${i + 1} on this page`}>
              <img src={s.src} alt="" />
            </button>
          ))}
          <button className="btn btn-quiet" onClick={() => write(new Date().toLocaleDateString())}>
            <CalendarDays size={18} /> Today's date
          </button>
          <button className="btn btn-quiet" onClick={() => write('')}>
            <Type size={18} /> Text
          </button>
        </div>
      )}
      {toolId === 'redact-pdf' && <p className="count-line">{stage.marks.now.length ? `${stage.marks.now.length} ${stage.marks.now.length === 1 ? 'area' : 'areas'} marked` : 'Nothing marked yet'}</p>}
      {mark && (
        <div className="mark-props">
          <h3>{{ text: 'Text', image: toolId === 'sign-pdf' ? 'Signature' : 'Image', highlight: 'Highlight', box: 'Box', ink: 'Drawing', redact: 'Redacted area' }[mark.kind]}</h3>
          {mark.kind !== 'image' && mark.kind !== 'redact' && (
            <div className="field">
              <span>Colour</span>
              <div className="inks">
                {(mark.kind === 'highlight' ? lights : swatches).map((c) => (
                  <label key={c} style={{ background: c }}>
                    <input
                      type="radio"
                      name="mark-color"
                      checked={mark.color === c}
                      aria-label={c}
                      onChange={() => {
                        stage.edit(mark.id, { color: c })
                        if (mark.kind !== 'highlight') stage.setColor(c)
                      }}
                    />
                  </label>
                ))}
              </div>
            </div>
          )}
          {(mark.kind === 'text' || mark.kind === 'box' || mark.kind === 'ink') && (
            <div className="field">
              <label htmlFor="mark-size">
                {mark.kind === 'text' ? 'Text size' : 'Line width'}
                <output>{mark.size}pt</output>
              </label>
              <input id="mark-size" type="range" min={mark.kind === 'text' ? 6 : 1} max={mark.kind === 'text' ? 96 : 16} value={mark.size} onChange={(e) => stage.edit(mark.id, { size: Number(e.target.value) }, true)} />
            </div>
          )}
          {mark.kind === 'text' && (
            <label className="toggle">
              <input type="checkbox" role="switch" checked={Boolean(mark.bold)} onChange={(e) => stage.edit(mark.id, { bold: e.target.checked })} />
              <span>Bold</span>
            </label>
          )}
          {item.pageCount > 1 && (
            <button className="btn btn-quiet" onClick={() => repeat(mark)}>
              <Copy size={18} /> Repeat on every page
            </button>
          )}
        </div>
      )}
      {signing && (
        <SignatureDialog
          onClose={() => setSigning(false)}
          onDone={(s) => {
            setSignatures((all) => [...all, s])
            setSigning(false)
            place(s)
          }}
        />
      )}
    </>
  )
}
