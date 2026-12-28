import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { profile } from '../lib/store'
import { Dialog } from './Dialog'

const hands = ['Homemade Apple', 'Dancing Script', 'Caveat']
const inks = ['#15173a', '#2233e6', '#b3202c']

/** Cuts empty space from around a drawing. */
function trim(canvas: HTMLCanvasElement) {
  const { width: w, height: h } = canvas
  const px = canvas.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, w, h).data
  let [x1, y1, x2, y2] = [w, h, -1, -1]
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (px[(y * w + x) * 4 + 3] > 8) {
        x1 = Math.min(x1, x)
        x2 = Math.max(x2, x)
        y1 = Math.min(y1, y)
        y2 = Math.max(y2, y)
      }
  if (x2 < 0) return null
  const out = document.createElement('canvas')
  out.width = x2 - x1 + 13
  out.height = y2 - y1 + 13
  out.getContext('2d')!.drawImage(canvas, 6 - x1, 6 - y1)
  return out
}

export interface Signature {
  src: string
  ratio: number
}

export function SignatureDialog({ onClose, onDone }: { onClose: () => void; onDone: (s: Signature) => void }) {
  const [tab, setTab] = useState<'draw' | 'type' | 'upload'>('draw')
  const [ink, setInk] = useState(inks[0])
  const [name, setName] = useState(profile.get().name)
  const [hand, setHand] = useState(hands[0])
  const [strokes, setStrokes] = useState<[number, number][][]>([])
  const [upload, setUpload] = useState<HTMLCanvasElement | null>(null)
  const pad = useRef<HTMLCanvasElement>(null)
  const drawing = useRef(false)

  useEffect(() => {
    const canvas = pad.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')!
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.strokeStyle = ink
    ctx.lineCap = ctx.lineJoin = 'round'
    ctx.lineWidth = 7
    for (const s of strokes) {
      ctx.beginPath()
      ctx.moveTo(...s[0])
      // Curves through midpoints smooth out the pointer's steps.
      for (let i = 1; i < s.length - 1; i++) ctx.quadraticCurveTo(...s[i], (s[i][0] + s[i + 1][0]) / 2, (s[i][1] + s[i + 1][1]) / 2)
      ctx.lineTo(...s.at(-1)!)
      ctx.stroke()
    }
  }, [strokes, ink, tab])

  const at = (e: PointerEvent<HTMLCanvasElement>): [number, number] => {
    const b = e.currentTarget.getBoundingClientRect()
    return [((e.clientX - b.left) / b.width) * e.currentTarget.width, ((e.clientY - b.top) / b.height) * e.currentTarget.height]
  }
  const done = async () => {
    let canvas: HTMLCanvasElement | null = null
    if (tab === 'draw') canvas = pad.current
    if (tab === 'upload') canvas = upload
    if (tab === 'type') {
      await document.fonts.load(`160px "${hand}"`)
      canvas = document.createElement('canvas')
      const ctx = canvas.getContext('2d')!
      ctx.font = `160px "${hand}"`
      canvas.width = ctx.measureText(name).width + 160
      canvas.height = 420
      ctx.font = `160px "${hand}"`
      ctx.fillStyle = ink
      ctx.fillText(name, 80, 250)
    }
    const cut = canvas && trim(canvas)
    if (cut) onDone({ src: cut.toDataURL('image/png'), ratio: cut.height / cut.width })
  }
  const ready = tab === 'draw' ? strokes.length > 0 : tab === 'type' ? name.trim() !== '' : upload !== null

  return (
    <Dialog title="Create a signature" onClose={onClose}>
      <div className="segments sig-tabs" role="group" aria-label="How to sign">
        {(['draw', 'type', 'upload'] as const).map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>
            {t === 'draw' ? 'Draw' : t === 'type' ? 'Type' : 'Upload'}
          </button>
        ))}
      </div>
      {tab === 'draw' && (
        <div className="sig-pad">
          <canvas
            ref={pad}
            width={1160}
            height={440}
            aria-label="Draw your signature here"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              drawing.current = true
              const p = at(e)
              setStrokes((s) => [...s, [p, p]])
            }}
            onPointerMove={(e) => {
              if (!drawing.current) return
              const p = at(e)
              setStrokes((s) => [...s.slice(0, -1), [...s.at(-1)!, p]])
            }}
            onPointerUp={() => (drawing.current = false)}
            onPointerCancel={() => (drawing.current = false)}
          />
          {!strokes.length && <p>Sign here with your mouse, finger or pen</p>}
          {strokes.length > 0 && (
            <button className="btn btn-bare" onClick={() => setStrokes([])}>
              Clear
            </button>
          )}
        </div>
      )}
      {tab === 'type' && (
        <>
          <label className="field">
            Your name
            <input className="control" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          </label>
          <div className="sig-hands" role="radiogroup" aria-label="Handwriting">
            {hands.map((h) => (
              <label key={h}>
                <input type="radio" name="hand" checked={hand === h} onChange={() => setHand(h)} />
                <span style={{ fontFamily: h, color: ink }}>{name || 'Your name'}</span>
              </label>
            ))}
          </div>
        </>
      )}
      {tab === 'upload' && (
        <label className="sig-upload">
          {upload ? <img src={upload.toDataURL()} alt="Your signature" /> : 'Choose a photo of your signature on white paper'}
          <input
            type="file"
            accept="image/*"
            onChange={async (e) => {
              const file = e.target.files?.[0]
              if (!file) return
              const { toCanvas } = await import('../lib/engine/core')
              const canvas = await toCanvas(file, 0, 1000)
              const ctx = canvas.getContext('2d', { willReadFrequently: true })!
              const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
              // White paper becomes see-through; ink stays.
              for (let i = 0; i < img.data.length; i += 4) {
                const light = Math.min(img.data[i], img.data[i + 1], img.data[i + 2])
                img.data[i + 3] = Math.min(img.data[i + 3], Math.max(0, Math.min(255, (205 - light) * 4)))
              }
              ctx.putImageData(img, 0, 0)
              setUpload(canvas)
            }}
          />
        </label>
      )}
      <div className="sig-foot">
        {tab !== 'upload' && (
          <div className="inks" role="radiogroup" aria-label="Ink colour">
            {inks.map((c, i) => (
              <label key={c} style={{ background: c }}>
                <input type="radio" name="ink" checked={ink === c} onChange={() => setInk(c)} aria-label={['Black', 'Blue', 'Red'][i]} />
              </label>
            ))}
          </div>
        )}
        <button className="btn btn-main" disabled={!ready} onClick={done}>
          Use signature
        </button>
      </div>
    </Dialog>
  )
}
