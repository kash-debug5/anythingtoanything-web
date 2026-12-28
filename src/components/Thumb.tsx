import { FileWarning, Lock } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { formatStock } from '../data/stocks'
import { thumbnail } from '../lib/pdfjs'
import type { Item } from '../types'

const label = { pdf: 'PDF', image: 'JPG', word: 'Word', excel: 'Excel', powerpoint: 'PowerPoint', html: 'HTML' } as const

/** A picture of one page (or one image). Loads when it scrolls into view. */
export function Thumb({ item, index = 0, rotation = 0, children }: { item: Item; index?: number; rotation?: number; children?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [src, setSrc] = useState('')
  const [seen, setSeen] = useState(false)
  const picture = item.state === 'ready' && (item.kind === 'pdf' || item.kind === 'image')

  useEffect(() => {
    const watch = new IntersectionObserver(([e]) => e.isIntersecting && setSeen(true), { rootMargin: '300px' })
    watch.observe(ref.current!)
    return () => watch.disconnect()
  }, [])
  useEffect(() => {
    if (!seen || !picture) return
    let live = true
    if (item.kind === 'image') {
      const url = URL.createObjectURL(item.file)
      setSrc(url)
      return () => URL.revokeObjectURL(url)
    }
    thumbnail(item, index).then((u) => live && setSrc(u), () => {})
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
        <div className="thumb-blank paper" style={{ '--sheet': item.kind === 'pdf' ? '#fff' : formatStock[label[item.kind]] } as CSSProperties}>
          {item.state === 'locked' ? <Lock size={30} /> : item.state === 'broken' ? <FileWarning size={30} /> : picture || item.state === 'loading' ? <span className="shimmer" /> : <b className="display">{label[item.kind]}</b>}
        </div>
      )}
    </div>
  )
}
