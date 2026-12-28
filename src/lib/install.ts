import { useSyncExternalStore } from 'react'

interface InstallEvent extends Event {
  prompt: () => Promise<unknown>
}
let offer: InstallEvent | null = null
const listeners = new Set<() => void>()
const set = (e: InstallEvent | null) => {
  offer = e
  listeners.forEach((l) => l())
}

if (typeof window !== 'undefined') {
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    set(e as InstallEvent)
  })
  addEventListener('appinstalled', () => set(null))
}

export function useInstall() {
  const ready = useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => offer !== null,
    () => false,
  )
  return {
    ready,
    ask: () => {
      void offer?.prompt()
      set(null)
    },
  }
}
