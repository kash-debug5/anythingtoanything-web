import { DndContext, KeyboardSensor, MouseSensor, TouchSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core'
import { SortableContext, arrayMove, rectSortingStrategy, sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ArrowDownAZ, LockKeyholeOpen, RotateCcw, RotateCw, X } from 'lucide-react'
import { useState, type CSSProperties, type ReactNode } from 'react'
import type { Tool } from '../../data/tools'
import { bytes, count } from '../../lib/format'
import type { Item, Options } from '../../types'
import { FileName } from '../FileName'
import { Thumb } from '../Thumb'

export const useSortSensors = () =>
  useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

export function PasswordForm({ item, onPassword, label = 'Password' }: { item: Item; onPassword: (p: string) => void; label?: string }) {
  const [value, setValue] = useState('')
  return (
    <form
      className="pass"
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
      onSubmit={(e) => {
        e.preventDefault()
        if (value) onPassword(value)
      }}
    >
      <label>
        <span className="sr">
          {label} for {item.name}
        </span>
        <input className="control" type="password" autoComplete="off" placeholder={label} value={value} onChange={(e) => setValue(e.target.value)} />
      </label>
      <button className="btn btn-main" disabled={!value} aria-label="Unlock">
        <LockKeyholeOpen size={18} />
      </button>
      {item.password !== undefined && <small role="alert">That password did not work.</small>}
    </form>
  )
}

/** Shows roughly where a page number or watermark will land. */
function Overlay({ tool, options }: { tool: Tool; options: Options }): ReactNode {
  const [row, col] = String(options.position ?? '').split('-')
  if (tool.id === 'page-numbers') {
    return (
      <span className="ov ov-num" data-row={row} data-col={col} style={{ color: String(options.color), fontSize: `${Number(options.size) / 6.4}cqw` }}>
        {options.format === 'n' ? String(options.start) : options.format === 'page' ? `Page ${options.start}` : options.format === 'of' ? `${options.start} of 9` : `Page ${options.start} of 9`}
      </span>
    )
  }
  if (tool.id === 'watermark-pdf') {
    const text = String(options.text).trim()
    const scale = Number(options.scale) * (options.tile ? 0.5 : 1)
    const style: CSSProperties = { opacity: Number(options.opacity) / 100, transform: `rotate(${-Number(options.angle)}deg)`, color: String(options.color) }
    const one = options.kind === 'image' ? (options.image ? <img src={String(options.image)} alt="" style={{ ...style, width: `${scale}cqw` }} /> : null) : <b style={{ ...style, fontSize: `${(scale / Math.max(2, text.length)) * 1.45}cqw` }}>{text}</b>
    return (
      <span className="ov ov-mark" data-row={options.tile ? 'middle' : row} data-col={options.tile ? 'center' : col} data-tile={options.tile || undefined}>
        {options.tile ? Array.from({ length: 12 }, (_, i) => <i key={i}>{one}</i>) : one}
      </span>
    )
  }
  return null
}

function FileCard({ item, tool, options, turn, onRemove, onRotate, onPassword }: { item: Item; tool: Tool; options: Options; turn: number; onRemove: () => void; onRotate: (by: number) => void; onPassword: (p: string) => void }) {
  const sort = useSortable({ id: item.id, disabled: !tool.multiple })
  return (
    <li ref={sort.setNodeRef} className="file" data-dragging={sort.isDragging || undefined} style={{ transform: CSS.Transform.toString(sort.transform), transition: sort.transition }}>
      <div className="file-grab" {...sort.attributes} {...sort.listeners} role={tool.multiple ? 'button' : undefined} tabIndex={tool.multiple ? 0 : undefined} aria-label={tool.multiple ? `Move ${item.name}` : undefined} aria-describedby={undefined}>
        <Thumb item={item} rotation={item.rotation + turn}>
          <Overlay tool={tool} options={options} />
        </Thumb>
      </div>
      <div className="file-tools">
        {tool.rotatable && item.state === 'ready' && (
          <>
            <button className="icon-btn" onClick={() => onRotate(-90)} aria-label={`Turn ${item.name} left`}>
              <RotateCcw size={18} />
            </button>
            <button className="icon-btn" onClick={() => onRotate(90)} aria-label={`Turn ${item.name} right`}>
              <RotateCw size={18} />
            </button>
          </>
        )}
        <button className="icon-btn" onClick={onRemove} aria-label={`Remove ${item.name}`}>
          <X size={18} />
        </button>
      </div>
      <FileName name={item.name} className="file-name" />
      <p className="file-meta">
        {item.state === 'broken' ? (tool.id === 'repair-pdf' ? 'Damaged, ready to repair' : 'Cannot be read') : item.state === 'locked' ? 'Locked with a password' : `${bytes(item.file.size)}${item.kind === 'pdf' && item.pageCount ? `, ${count(item.pageCount, 'page')}` : ''}`}
      </p>
      {item.state === 'locked' && <PasswordForm item={item} onPassword={onPassword} />}
    </li>
  )
}

export function Files({
  tool,
  items,
  options,
  onItems,
  onRemove,
  onPassword,
}: {
  tool: Tool
  items: Item[]
  options: Options
  onItems: (f: (items: Item[]) => Item[]) => void
  onRemove: (id: string) => void
  onPassword: (id: string, password: string) => void
}) {
  const sensors = useSortSensors()
  return (
    <div className="files-area">
      {tool.multiple && items.length > 1 && (
        <button className="btn btn-quiet sort-btn" onClick={() => onItems((all) => [...all].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })))}>
          <ArrowDownAZ size={18} /> Sort by name
        </button>
      )}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={({ active, over }) => over && active.id !== over.id && onItems((all) => arrayMove(all, all.findIndex((i) => i.id === active.id), all.findIndex((i) => i.id === over.id)))}
      >
        <SortableContext items={items} strategy={rectSortingStrategy}>
          <ul className="files" data-one={items.length === 1 || undefined}>
            {items.map((item) => (
              <FileCard
                key={item.id}
                item={item}
                tool={tool}
                options={options}
                turn={tool.id === 'rotate-pdf' ? Number(options.angle) : 0}
                onRemove={() => onRemove(item.id)}
                onRotate={(by) => onItems((all) => all.map((i) => (i.id === item.id ? { ...i, rotation: i.rotation + by } : i)))}
                onPassword={(p) => onPassword(item.id, p)}
              />
            ))}
          </ul>
        </SortableContext>
      </DndContext>
    </div>
  )
}
