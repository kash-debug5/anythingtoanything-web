import { ChevronLeft, ChevronRight, Highlighter, ImagePlus, Minus, MousePointer2, Pen, Plus, Redo2, Square, SquareX, Trash2, Type, Undo2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import { openDoc, renderPage } from '../../lib/pdfjs'
import type { Item, Mark, Rect } from '../../types'
import { Thumb } from '../Thumb'
import type { Stage, StageTool } from './useStage'

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
const highlightColor = '#ffe45c'

let ruler: CanvasRenderingContext2D | null = null
/** Size of a text mark in points, matching how the PDF engine will draw it. */
export function textSize(text: string, size: number, bold?: boolean) {
  ruler ??= document.createElement('canvas').getContext('2d')!
  ruler.font = `${bold ? 700 : 400} 100px Helvetica, Arial, sans-serif`
  const lines = (text || 'Type here').split('\n')
  return { w: (Math.max(...lines.map((l) => ruler!.measureText(l).width)) * size) / 100 + size * 0.2, h: lines.length * size * 1.2 }
}

function MarkBox({ mark, stage, unit, size }: { mark: Mark; stage: Stage; unit: number; size: { w: number; h: number } }) {
  const on = stage.selected === mark.id
  const start = useRef<{ x: number; y: number; m: Mark; resize: boolean; moved: boolean } | null>(null)
  const area = useRef<HTMLTextAreaElement>(null)
  const isText = mark.kind === 'text'
  const w = isText ? textSize(mark.text ?? '', mark.size!, mark.bold).w / size.w : mark.w
  const h = isText ? textSize(mark.text ?? '', mark.size!, mark.bold).h / size.h : mark.h

  useEffect(() => {
    if (on && isText && !mark.text) area.current?.focus()
  }, [on, isText, mark.text])

  const down = (e: PointerEvent, resize = false) => {
    if (stage.tool !== 'select' && stage.tool !== 'redact') return
    e.stopPropagation()
    stage.select(mark.id)
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    start.current = { x: e.clientX, y: e.clientY, m: mark, resize, moved: false }
  }
  const move = (e: PointerEvent) => {
    const s = start.current
    if (!s) return
    const dx = (e.clientX - s.x) / (size.w * unit)
    const dy = (e.clientY - s.y) / (size.h * unit)
    if (!s.moved && Math.hypot(e.clientX - s.x, e.clientY - s.y) < 4) return
    const merge = s.moved
    s.moved = true
    if (!s.resize) {
      stage.edit(mark.id, { x: clamp(s.m.x + dx, -w / 2, 1 - w / 2), y: clamp(s.m.y + dy, -h / 2, 1 - h / 2) }, merge)
    } else if (isText) {
      stage.edit(mark.id, { size: clamp(Math.round(s.m.size! * (1 + dx / Math.max(0.02, w))), 6, 144) }, merge)
    } else if (mark.kind === 'image') {
      const k = Math.max(0.02 / s.m.w, 1 + dx / s.m.w)
      stage.edit(mark.id, { w: s.m.w * k, h: s.m.h * k }, merge)
    } else stage.edit(mark.id, { w: clamp(s.m.w + dx, 0.005, 1 - s.m.x), h: clamp(s.m.h + dy, 0.005, 1 - s.m.y) }, merge)
  }
  const up = () => {
    if (start.current && !start.current.moved && isText && on) area.current?.focus()
    start.current = null
  }

  const style: CSSProperties = { left: `${mark.x * 100}%`, top: `${mark.y * 100}%`, width: `${w * 100}%`, height: `${h * 100}%` }
  if (mark.kind === 'highlight') Object.assign(style, { background: mark.color, mixBlendMode: 'multiply' })
  if (mark.kind === 'box') Object.assign(style, { boxShadow: `inset 0 0 0 ${(mark.size ?? 2) * unit}px ${mark.color}` })
  if (mark.kind === 'redact') Object.assign(style, { background: '#000' })

  return (
    <div className="mark" data-kind={mark.kind} data-on={on || undefined} style={style} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      {isText && (
        <textarea
          ref={area}
          aria-label="Text on the page"
          value={mark.text}
          placeholder="Type here"
          spellCheck={false}
          wrap="off"
          onFocus={() => stage.select(mark.id)}
          onChange={(e) => stage.edit(mark.id, { text: e.target.value }, true)}
          onBlur={() => !mark.text?.trim() && stage.drop(mark.id)}
          style={{ font: `${mark.bold ? 700 : 400} ${mark.size! * unit}px/1.2 Helvetica, Arial, sans-serif`, color: mark.color }}
        />
      )}
      {mark.kind === 'image' && <img src={mark.src} alt="" draggable={false} />}
      {mark.kind === 'ink' && (
        <svg viewBox="0 0 1 1" preserveAspectRatio="none">
          <polyline points={mark.points!.map((p) => p.join()).join(' ')} fill="none" stroke={mark.color} strokeWidth={(mark.size ?? 2) * unit} vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
      {on && (
        <>
          <button className="mark-del" aria-label="Delete" onPointerDown={(e) => e.stopPropagation()} onClick={() => stage.drop(mark.id)}>
            <Trash2 size={15} />
          </button>
          {mark.kind !== 'ink' && <i className="mark-size" onPointerDown={(e) => down(e, true)} />}
        </>
      )}
    </div>
  )
}

function CropBox({ value, onChange }: { value: Rect; onChange: (r: Rect) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const start = useRef<{ x: number; y: number; r: Rect; dir: string } | null>(null)
  const down = (dir: string) => (e: PointerEvent) => {
    e.stopPropagation()
    box.current!.setPointerCapture(e.pointerId)
    start.current = { x: e.clientX, y: e.clientY, r: value, dir }
  }
  const nudge = (dir: string, dx: number, dy: number, r: Rect) => {
    if (dir === 'move') return onChange({ ...r, x: clamp(r.x + dx, 0, 1 - r.w), y: clamp(r.y + dy, 0, 1 - r.h) })
    const min = 0.04
    let [x1, y1, x2, y2] = [r.x, r.y, r.x + r.w, r.y + r.h]
    if (dir.includes('w')) x1 = clamp(x1 + dx, 0, x2 - min)
    if (dir.includes('e')) x2 = clamp(x2 + dx, x1 + min, 1)
    if (dir.includes('n')) y1 = clamp(y1 + dy, 0, y2 - min)
    if (dir.includes('s')) y2 = clamp(y2 + dy, y1 + min, 1)
    onChange({ x: x1, y: y1, w: x2 - x1, h: y2 - y1 })
  }
  return (
    <div
      ref={box}
      className="crop"
      tabIndex={0}
      role="group"
      aria-label="Crop frame. Arrow keys move it, Shift and arrow keys resize it."
      style={{ left: `${value.x * 100}%`, top: `${value.y * 100}%`, width: `${value.w * 100}%`, height: `${value.h * 100}%` }}
      onPointerDown={down('move')}
      onPointerMove={(e) => {
        const s = start.current
        if (!s) return
        const page = box.current!.parentElement!.getBoundingClientRect()
        nudge(s.dir, (e.clientX - s.x) / page.width, (e.clientY - s.y) / page.height, s.r)
      }}
      onPointerUp={() => (start.current = null)}
      onPointerCancel={() => (start.current = null)}
      onKeyDown={(e) => {
        const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
        if (!d) return
        e.preventDefault()
        nudge(e.shiftKey ? 'se' : 'move', d[0] * 0.01, d[1] * 0.01, value)
      }}
    >
      {['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map((d) => (
        <i key={d} data-dir={d} onPointerDown={down(d)} />
      ))}
    </div>
  )
}

const editTools: [StageTool, string, ReactNode][] = [
  ['select', 'Select', <MousePointer2 size={20} key="s" />],
  ['text', 'Text', <Type size={20} key="t" />],
  ['highlight', 'Highlight', <Highlighter size={20} key="h" />],
  ['box', 'Box', <Square size={20} key="b" />],
  ['ink', 'Draw', <Pen size={20} key="p" />],
]

export function StageCanvas({ toolId, item, stage, onImage }: { toolId: string; item: Item; stage: Stage; onImage: (file: File) => void }) {
  const { page, zoom, tool, size, setSize } = stage
  const scroller = useRef<HTMLDivElement>(null)
  const canvasBox = useRef<HTMLDivElement>(null)
  const imageInput = useRef<HTMLInputElement>(null)
  const [room, setRoom] = useState({ w: 600, h: 700 })
  const [draft, setDraft] = useState<Omit<Mark, 'id' | 'page'> | null>(null)
  const origin = useRef<[number, number] | null>(null)

  useEffect(() => {
    const watch = new ResizeObserver(([e]) => setRoom({ w: e.contentRect.width, h: e.contentRect.height }))
    watch.observe(scroller.current!)
    return () => watch.disconnect()
  }, [])

  const fit = Math.min(room.w / size.w, Math.max(room.h, 480) / size.h, 2)
  const unit = Math.max(0.1, fit * zoom)

  useEffect(() => {
    let live = true
    ;(async () => {
      const doc = await openDoc(item)
      const v = (await doc.getPage(page + 1)).getViewport({ scale: 1 })
      if (!live) return
      setSize({ w: v.width, h: v.height })
    })().catch(() => {})
    return () => {
      live = false
    }
  }, [item, page, setSize])

  useEffect(() => {
    let live = true
    const timer = setTimeout(async () => {
      const canvas = await renderPage(await openDoc(item), page, unit * Math.min(2, devicePixelRatio)).catch(() => null)
      if (live && canvas) canvasBox.current?.replaceChildren(canvas)
    }, 60)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [item, page, unit])

  const { selected, edit, drop, select, setTool, marks } = stage
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select, dialog, .crop')) return
      const mark = marks.now.find((m) => m.id === selected)
      if (e.key === 'Escape') {
        select(null)
        if (toolId !== 'redact-pdf') setTool('select')
      }
      if (!mark) return
      if (e.key === 'Delete' || e.key === 'Backspace') drop(mark.id)
      const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
      if (d) {
        e.preventDefault()
        edit(mark.id, { x: mark.x + (d[0] * (e.shiftKey ? 10 : 1)) / size.w, y: mark.y + (d[1] * (e.shiftKey ? 10 : 1)) / size.h })
      }
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [selected, marks.now, edit, drop, select, setTool, size, toolId])

  const point = useCallback((e: PointerEvent): [number, number] => {
    const b = canvasBox.current!.getBoundingClientRect()
    return [clamp((e.clientX - b.left) / b.width, 0, 1), clamp((e.clientY - b.top) / b.height, 0, 1)]
  }, [])

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (toolId === 'crop-pdf') return
    if (tool === 'select') return stage.select(null)
    const [x, y] = point(e)
    if (tool === 'text') {
      e.preventDefault()
      stage.add({ kind: 'text', x, y: y - 9 / size.h, w: 0, h: 0, text: '', size: 16, color: stage.color })
      stage.setTool('select')
      return
    }
    e.currentTarget.setPointerCapture(e.pointerId)
    origin.current = [x, y]
    stage.select(null)
    const color = tool === 'highlight' ? highlightColor : stage.color
    setDraft({ kind: tool, x, y, w: 0, h: 0, color, size: 2, points: tool === 'ink' ? [[x, y]] : undefined })
  }
  const move = (e: PointerEvent) => {
    if (!origin.current || !draft) return
    const [x, y] = point(e)
    const [ox, oy] = origin.current
    if (draft.kind === 'ink') setDraft({ ...draft, points: [...draft.points!, [x, y]] })
    else setDraft({ ...draft, x: Math.min(x, ox), y: Math.min(y, oy), w: Math.abs(x - ox), h: Math.abs(y - oy) })
  }
  const up = () => {
    if (draft) {
      if (draft.kind === 'ink') {
        const xs = draft.points!.map((p) => p[0])
        const ys = draft.points!.map((p) => p[1])
        const [x, y] = [Math.min(...xs), Math.min(...ys)]
        const w = Math.max(0.001, Math.max(...xs) - x)
        const h = Math.max(0.001, Math.max(...ys) - y)
        if (draft.points!.length > 2) {
          stage.add({ ...draft, x, y, w, h, points: draft.points!.map(([a, b]) => [(a - x) / w, (b - y) / h]) })
          stage.select(null)
        }
      } else if (draft.w > 0.006 && draft.h > 0.004) {
        stage.add(draft)
        if (draft.kind !== 'redact') stage.setTool('select')
      }
    }
    setDraft(null)
    origin.current = null
  }

  const marked = new Set(marks.now.map((m) => m.page))
  return (
    <div className="stage">
      <div className="bar">
        {toolId === 'edit-pdf' &&
          editTools.map(([id, label, icon]) => (
            <button key={id} className="tool-btn" aria-pressed={tool === id} onClick={() => stage.setTool(id)}>
              {icon}
              <span>{label}</span>
            </button>
          ))}
        {toolId === 'edit-pdf' && (
          <button className="tool-btn" onClick={() => imageInput.current?.click()}>
            <ImagePlus size={20} />
            <span>Image</span>
          </button>
        )}
        {toolId === 'redact-pdf' && (
          <>
            <button className="tool-btn" aria-pressed={tool === 'redact'} onClick={() => stage.setTool('redact')}>
              <SquareX size={20} />
              <span>Mark</span>
            </button>
            <button className="tool-btn" aria-pressed={tool === 'select'} onClick={() => stage.setTool('select')}>
              <MousePointer2 size={20} />
              <span>Adjust</span>
            </button>
          </>
        )}
        <input
          ref={imageInput}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) onImage(f)
          }}
        />
        <span className="bar-end">
          {toolId !== 'crop-pdf' && (
            <>
              <button className="icon-btn" disabled={!marks.canUndo} onClick={marks.undo} aria-label="Undo">
                <Undo2 size={20} />
              </button>
              <button className="icon-btn" disabled={!marks.canRedo} onClick={marks.redo} aria-label="Redo">
                <Redo2 size={20} />
              </button>
            </>
          )}
          <button className="icon-btn" onClick={() => stage.setZoom(Math.max(0.5, zoom / 1.25))} aria-label="Zoom out">
            <Minus size={20} />
          </button>
          <button className="zoom" onClick={() => stage.setZoom(1)} aria-label="Fit page">
            {Math.round(unit * 75)}%
          </button>
          <button className="icon-btn" onClick={() => stage.setZoom(Math.min(5, zoom * 1.25))} aria-label="Zoom in">
            <Plus size={20} />
          </button>
        </span>
      </div>
      <div className="stage-main">
        {item.pageCount > 1 && (
          <ul className="rail" aria-label="Pages">
            {Array.from({ length: item.pageCount }, (_, i) => (
              <li key={i}>
                <button aria-current={i === page || undefined} aria-label={`Page ${i + 1}${marked.has(i) ? ', has changes' : ''}`} data-marked={marked.has(i) || undefined} onClick={() => stage.setPage(i)}>
                  <Thumb item={item} index={i} />
                  {i + 1}
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className="stage-scroll" ref={scroller}>
          <div
            className="stage-page"
            data-tool={toolId === 'crop-pdf' ? undefined : tool}
            style={{ width: size.w * unit, height: size.h * unit }}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
          >
            <div className="stage-canvas" ref={canvasBox} />
            {marks.now.filter((m) => m.page === page).map((m) => (
              <MarkBox key={m.id} mark={m} stage={stage} unit={unit} size={size} />
            ))}
            {draft &&
              (draft.kind === 'ink' ? (
                <svg className="draft-ink" viewBox="0 0 1 1" preserveAspectRatio="none">
                  <polyline points={draft.points!.map((p) => p.join()).join(' ')} fill="none" stroke={draft.color} strokeWidth={2 * unit} vectorEffect="non-scaling-stroke" strokeLinecap="round" />
                </svg>
              ) : (
                <div className="mark" data-kind={draft.kind} style={{ left: `${draft.x * 100}%`, top: `${draft.y * 100}%`, width: `${draft.w * 100}%`, height: `${draft.h * 100}%`, background: draft.kind === 'redact' ? '#000' : draft.kind === 'highlight' ? draft.color : undefined, mixBlendMode: draft.kind === 'highlight' ? 'multiply' : undefined, boxShadow: draft.kind === 'box' ? `inset 0 0 0 ${2 * unit}px ${draft.color}` : undefined }} />
              ))}
            {toolId === 'crop-pdf' && <CropBox value={stage.crop} onChange={stage.setCrop} />}
          </div>
        </div>
      </div>
      {item.pageCount > 1 && (
        <div className="pager">
          <button className="icon-btn" disabled={!page} onClick={() => stage.setPage(page - 1)} aria-label="Previous page">
            <ChevronLeft size={20} />
          </button>
          Page {page + 1} of {item.pageCount}
          <button className="icon-btn" disabled={page >= item.pageCount - 1} onClick={() => stage.setPage(page + 1)} aria-label="Next page">
            <ChevronRight size={20} />
          </button>
        </div>
      )}
    </div>
  )
}
