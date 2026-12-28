import { useCallback, useEffect, useState } from 'react'

/** State with undo and redo. Pass `merge` while dragging so one drag is one step. */
export function useUndo<T>(initial: T, active: boolean) {
  const [{ past, now, future }, set] = useState<{ past: T[]; now: T; future: T[] }>({ past: [], now: initial, future: [] })

  const change = useCallback((next: T | ((now: T) => T), merge = false) => {
    set((s) => {
      const value = typeof next === 'function' ? (next as (now: T) => T)(s.now) : next
      if (value === s.now) return s
      return merge ? { ...s, now: value } : { past: [...s.past.slice(-60), s.now], now: value, future: [] }
    })
  }, [])
  const undo = useCallback(() => set((s) => (s.past.length ? { past: s.past.slice(0, -1), now: s.past.at(-1)!, future: [s.now, ...s.future] } : s)), [])
  const redo = useCallback(() => set((s) => (s.future.length ? { past: [...s.past, s.now], now: s.future[0], future: s.future.slice(1) } : s)), [])

  useEffect(() => {
    if (!active) return
    const key = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || (e.target as HTMLElement).closest?.('input, textarea, dialog')) return
      const k = e.key.toLowerCase()
      if (k === 'z' || k === 'y') {
        e.preventDefault()
        if (k === 'y' || e.shiftKey) redo()
        else undo()
      }
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [active, undo, redo])

  return { now, change, undo, redo, canUndo: past.length > 0, canRedo: future.length > 0 }
}
