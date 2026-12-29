import { useEffect, useState, type CSSProperties } from 'react'
import type { Tool } from '../data/tools'
import type { Item } from '../types'
import { thumbnail } from '../lib/pdfjs'
import { previewOf } from '../lib/preview'
import { FormatSheet } from './FormatSheet'
import { stockStyle } from './ToolCard'

/** The file's first page passes through the seam and comes out on the tool's paper. */
export function Busy({ tool, item, sheet: source, fraction, label, onCancel }: { tool: Tool; item?: Item; sheet?: { file: File; format: string | null; to?: string }; fraction: number; label?: string; onCancel?: () => void }) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    if (!source) return
    let live = true
    previewOf(source.file, source.format).then((u) => live && u && setSrc(u))
    return () => {
      live = false
    }
  }, [source?.file])
  useEffect(() => {
    if (!item || item.state !== 'ready') return
    let live = true
    const made = item.kind === 'pdf' ? thumbnail(item, 0) : previewOf(item.file)
    made.then((u) => live && u && setSrc(u), () => {})
    return () => {
      live = false
    }
  }, [item])
  const percent = Math.round(fraction * 100)
  // Files with nothing to show are drawn: they go in as one type and come out as the other.
  const sheet = (format?: string | null) => (src ? <img src={src} alt="" /> : format ? <FormatSheet format={format} side="to" /> : <span className="paper" />)
  return (
    <section className="busy" style={{ ...stockStyle(tool), '--done': fraction } as CSSProperties}>
      <div className="busy-feed" aria-hidden="true">
        <div className="busy-half busy-in">
          <div className="busy-sheet">{sheet(source?.format)}</div>
        </div>
        <div className="busy-half busy-out">
          <div className="busy-sheet busy-tint">{sheet(source?.to)}</div>
        </div>
      </div>
      <div className="busy-text">
        <h1 className="display">{tool.busy}</h1>
        <p role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={tool.busy}>
          <b>{percent}%</b> <span>{label}</span>
        </p>
        {onCancel && (
          <button className="btn btn-quiet busy-stop" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </section>
  )
}
