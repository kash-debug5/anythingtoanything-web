import { useState } from 'react'
import { uid } from '../../lib/format'
import { useUndo } from '../../lib/useUndo'
import type { Mark, Rect } from '../../types'

export type StageTool = 'select' | 'text' | 'highlight' | 'box' | 'ink' | 'redact'

/** Everything the page stage and its side panel share. */
export function useStage(toolId: string, active: boolean) {
  const marks = useUndo<Mark[]>([], active)
  const [crop, setCrop] = useState<Rect>({ x: 0.08, y: 0.08, w: 0.84, h: 0.84 })
  const [page, setPage] = useState(0)
  const [size, setSize] = useState({ w: 595, h: 842 })
  const [zoom, setZoom] = useState(1)
  const [selected, select] = useState<string | null>(null)
  const [tool, setTool] = useState<StageTool>(toolId === 'redact-pdf' ? 'redact' : 'select')
  const [color, setColor] = useState('#15173a')

  const add = (mark: Omit<Mark, 'id' | 'page'>) => {
    const m = { ...mark, id: uid(), page }
    marks.change((all) => [...all, m])
    select(m.id)
    return m.id
  }
  const edit = (id: string, patch: Partial<Mark>, merge = false) => marks.change((all) => all.map((m) => (m.id === id ? { ...m, ...patch } : m)), merge)
  const drop = (id: string) => {
    marks.change((all) => all.filter((m) => m.id !== id))
    select(null)
  }
  return { marks, crop, setCrop, page, setPage, size, setSize, zoom, setZoom, selected, select, tool, setTool, color, setColor, add, edit, drop }
}
export type Stage = ReturnType<typeof useStage>
