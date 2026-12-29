import { FileWarning, Lock } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { formatById, formatOfName, nameOf } from '../data/formats'
import { stockFor } from '../data/stocks'
import { previewOf } from '../lib/preview'
import { uid } from '../lib/format'
import { closeDoc, thumbnail } from '../lib/pdfjs'
import type { Item } from '../types'

/** A picture of one page (or one image). Loads when it scrolls into view. */
export function Thumb({ item, index = 0, rotation = 0, children }: { item: Item; index?: number; rotation?: number; children?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [src, setSrc] = useState('')
  const [seen, setSeen] = useState(false)
  const [blank, setBlank] = useState(false)
  const format = formatOfName(item.name) ?? 'jpg'
  const picture = item.state === 'ready' && (item.kind === 'pdf' || item.kind === 'image')

  useEffect(() => {
    const watch = new IntersectionObserver(([e]) => e.isIntersecting && setSeen(true), { rootMargin: '300px' })
    watch.observe(ref.current!)
    return () => watch.disconnect()
  }, [])
  useEffect(() => {
    if (!seen || !picture) return
    let live = true
    const made = item.kind === 'image' ? previewOf(item.file) : thumbnail(item, index)
    made.then((u) => live && (u ? setSrc(u) : setBlank(true)), () => live && setBlank(true))
    return () => {
      live = false
    }
  }, [seen, picture, item, index])

  return (
    <div className="thumb" ref={ref}>
      {src && picture ? (
        <div className="thumb-turn" style={{ '--turn': `${rotation}deg` } as CSSProperties} data-side={rotation % 180 !== 0 || undefined}>
          <img src={src} alt="" draggable={false} />
          {children}
        </div>
      ) : (
        <div className="thumb-blank paper" style={{ '--sheet': item.kind === 'pdf' ? '#fff' : stockFor(format) } as CSSProperties}>
          {item.state === 'locked' ? <Lock size={30} /> : item.state === 'broken' ? <FileWarning size={30} /> : (picture && !blank) || item.state === 'loading' ? <span className="shimmer" /> : <b className="display">{nameOf(format)}</b>}
        </div>
      )}
    </div>
  )
}

/** The same for any file at all. Types with nothing to show get a sheet with their name on it. */
export function FileSheet({ file, format }: { file: File; format: string | null }) {
  const [src, setSrc] = useState<string | null>()
  useEffect(() => {
    let live = true
    setSrc(undefined)
    const made = format === 'pdf' ? firstPage(file) : previewOf(file, format)
    made.then((u) => live && setSrc(u), () => live && setSrc(null))
    return () => {
      live = false
    }
  }, [file, format])
  const name = format ? nameOf(format) : (/\.([^.]{1,6})$/.exec(file.name)?.[1].toUpperCase() ?? 'File')
  return (
    <div className="thumb">
      {src ? (
        <div className="thumb-turn">
          <img src={src} alt="" draggable={false} />
        </div>
      ) : (
        <div className="thumb-blank paper" style={{ '--sheet': stockFor(format ?? 'other') } as CSSProperties}>
          {src === undefined && format && /^(image|video|pdf)$/.test(formatById.get(format)?.group ?? '') ? <span className="shimmer" /> : <b className="display" style={{ '--long': Math.min(1, 6 / name.length) } as CSSProperties}>{name}</b>}
        </div>
      )}
    </div>
  )
}

const pages = new WeakMap<File, Promise<string>>()
function firstPage(file: File) {
  const known = pages.get(file)
  if (known) return known
  const item: Item = { id: uid(), file, name: file.name, kind: 'pdf', rotation: 0, state: 'ready', pageCount: 0 }
  const made = thumbnail(item, 0).finally(() => closeDoc(item.id))
  pages.set(file, made)
  return made
}
