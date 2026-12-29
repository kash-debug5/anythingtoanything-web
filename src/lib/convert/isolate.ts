import type { Handoff } from '../store'

/* The Office engine uses threads, and browsers allow those only on an "isolated" page. The service worker adds the
   headers that isolate a page, but it cannot do so for the very first page of a first visit. When a job meets that
   case, its files are kept in this browser for a moment, the page loads again, and the job goes on by itself. */

const FLAG = 'ata.resume'
const TRIED = 'ata.isolated'

const store = () =>
  new Promise<IDBDatabase>((yes, no) => {
    const open = indexedDB.open('ata', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('resume')
    open.onsuccess = () => yes(open.result)
    open.onerror = () => no(open.error)
  })
async function run<T>(mode: IDBTransactionMode, act: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await store()
  try {
    return await new Promise<T>((yes, no) => {
      const change = db.transaction('resume', mode)
      const request = act(change.objectStore('resume'))
      change.oncomplete = () => yes(request.result)
      change.onerror = change.onabort = () => no(change.error)
    })
  } finally {
    db.close()
  }
}

const wait = (ms: number) => new Promise<never>((_, no) => setTimeout(() => no(new Error('Too slow')), ms))

/** The newest service worker, running and in charge of this page's next load. */
async function guard() {
  // Where workers are switched off, none ever turns up, so there is no point in waiting long.
  for (let n = 0; !(await navigator.serviceWorker.getRegistration()); n++) {
    if (n > 20) throw new Error('No service worker')
    await new Promise((go) => setTimeout(go, 200))
  }
  const ready = await navigator.serviceWorker.ready
  await ready.update().catch(() => {})
  const next = ready.installing ?? ready.waiting
  if (next && next.state !== 'activated') await new Promise<void>((done) => next.addEventListener('statechange', () => next.state === 'activated' && done()))
}

/** Loads the page again so that it is isolated, then picks the job up. Returns false where that cannot work. */
export async function isolate(job: Handoff & { route: string }): Promise<boolean> {
  if (self.crossOriginIsolated || !('serviceWorker' in navigator) || !import.meta.env.PROD) return false
  try {
    if (sessionStorage.getItem(TRIED)) return false
    await Promise.race([guard(), wait(40_000)])
    await run('readwrite', (s) => s.put(job, 'job'))
    sessionStorage.setItem(TRIED, '1')
    sessionStorage.setItem(FLAG, '1')
  } catch {
    return false
  }
  location.reload()
  return new Promise(() => {})
}

/** The job that was waiting for this page load, if there is one. It is deleted as it is read. */
export async function resume(route: string): Promise<Handoff | null> {
  try {
    if (!sessionStorage.getItem(FLAG)) return null
    sessionStorage.removeItem(FLAG)
    const job = await run<(Handoff & { route: string }) | undefined>('readonly', (s) => s.get('job'))
    await run('readwrite', (s) => s.clear())
    if (self.crossOriginIsolated) sessionStorage.removeItem(TRIED)
    return job?.route === route ? { ...job, go: true } : null
  } catch {
    return null
  }
}
