import { useEffect, useState, type CSSProperties } from 'react'
import type { Tool } from '../data/tools'
import type { Item } from '../types'
import { thumbnail } from '../lib/pdfjs'
import { stockStyle } from './ToolCard'

/** The file's first page passes through the seam and comes out on the tool's paper. */
export function Busy({ tool, item, fraction, label }: { tool: Tool; item?: Item; fraction: number; label?: string }) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    if (!item || item.state !== 'ready') return
    if (item.kind === 'image') {
      const url = URL.createObjectURL(item.file)
      setSrc(url)
      return () => URL.revokeObjectURL(url)
    }
    if (item.kind === 'pdf') thumbnail(item, 0).then(setSrc, () => {})
  }, [item])
  const percent = Math.round(fraction * 100)
  const sheet = src ? <img src={src} alt="" /> : <span className="paper" />
  return (
    <section className="busy" style={{ ...stockStyle(tool), '--done': fraction } as CSSProperties}>
      <div className="busy-feed" aria-hidden="true">
        <div className="busy-half busy-in">
          <div className="busy-sheet">{sheet}</div>
        </div>
        <div className="busy-half busy-out">
          <div className="busy-sheet busy-tint">{sheet}</div>
        </div>
      </div>
      <div className="busy-text">
        <h1 className="display">{tool.busy}</h1>
        <p role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={tool.busy}>
          <b>{percent}%</b> <span>{label}</span>
        </p>
      </div>
    </section>
  )
}
