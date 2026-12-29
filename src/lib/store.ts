import { useSyncExternalStore } from 'react'
import type { Options } from '../types'

/** A value kept in localStorage and shared by every component that uses the key. */
function stored<T>(key: string, initial: T) {
  const listeners = new Set<() => void>()
  let value = initial
  try {
    const raw = localStorage.getItem(key)
    if (raw) value = JSON.parse(raw) as T
  } catch {
    // Storage is blocked or the entry is damaged: start from the default.
  }
  return {
    get: () => value,
    set(next: T) {
      value = next
      try {
        localStorage.setItem(key, JSON.stringify(next))
      } catch {
        // Storage is blocked or full: keep the value for this visit only.
      }
      listeners.forEach((l) => l())
    },
    use: () =>
      useSyncExternalStore(
        (l) => (listeners.add(l), () => listeners.delete(l)),
        () => value,
        () => initial,
      ),
  }
}

export interface HistoryEntry {
  id: string
  tool: string
  files: string[]
  outputs: number
  bytes: number
  at: number
}

export interface Step {
  id: string
  tool: string
  options: Record<string, string | number | boolean>
}

export interface Workflow {
  id: string
  name: string
  steps: Step[]
}

export const profile = stored<{ name: string }>('ata.profile', { name: '' })
export const history = stored<HistoryEntry[]>('ata.history', [])
export const workflows = stored<Workflow[]>('ata.workflows', [
  { id: 'send-ready', name: 'Ready to send', steps: [{ id: 's1', tool: 'merge-pdf', options: { even: false } }, { id: 's2', tool: 'page-numbers', options: {} }, { id: 's3', tool: 'compress-pdf', options: { level: 'balanced' } }] },
  { id: 'draft-copy', name: 'Draft copy', steps: [{ id: 's1', tool: 'watermark-pdf', options: { text: 'DRAFT' } }, { id: 's2', tool: 'compress-pdf', options: { level: 'light' } }] },
])

export const addHistory = (entry: Omit<HistoryEntry, 'id' | 'at'>) =>
  history.set([{ ...entry, id: crypto.randomUUID(), at: Date.now() }, ...history.get()].slice(0, 30))

/** Files on their way from one screen to the next, with what is known about the job. Read once. */
export interface Handoff {
  files: File[]
  /** The type to convert from and to, for the Convert screen. */
  from?: string
  to?: string
  options?: Options
  /** Start at once: the person already pressed the button. */
  go?: boolean
}
let handoff: Handoff = { files: [] }
export const giveFiles = (files: File[], more: Omit<Handoff, 'files'> = {}) => void (handoff = { ...more, files })
export const takeFiles = () => {
  const now = handoff
  handoff = { files: [] }
  return now
}
