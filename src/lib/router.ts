import { useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'

/** Where the site is served from: "/" on its own domain, "/name/" in a sub-folder. */
export const base = import.meta.env.BASE_URL

/** The address of a page. Saved workflows live in the visitor's browser, so they share one page. */
export const hrefFor = (route: string) =>
  route === 'home' ? base : route.startsWith('run-') ? `${base}run/?flow=${encodeURIComponent(route.slice(4))}` : `${base}${route}/`

export function routeFrom(pathname: string, search = '') {
  const path = decodeURIComponent(pathname.startsWith(base) ? pathname.slice(base.length) : pathname.slice(1)).replace(/(^|\/)index\.html$/, '').replace(/^\/+|\/+$/g, '')
  if (!path) return 'home'
  const flow = path === 'run' && new URLSearchParams(search).get('flow')
  return flow ? `run-${flow}` : path
}

export const inBrowser = typeof window !== 'undefined'
const read = () => routeFrom(location.pathname, location.search)
const listeners = new Set<() => void>()
let current = inBrowser ? read() : 'home'

/** Used when pages are generated at build time. */
export const setServerRoute = (route: string) => void (current = route)

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

function show(route: string, top = 0) {
  if (route === current) return
  const swap = () => {
    current = route
    flushSync(() => listeners.forEach((l) => l()))
    window.scrollTo(0, top)
  }
  if (document.startViewTransition && !still() && !document.hidden) document.startViewTransition(swap)
  else swap()
}

if (inBrowser) addEventListener('popstate', () => show(read(), history.state?.top ?? 0))

export function navigate(route: string) {
  if (route === current) return window.scrollTo({ top: 0, behavior: 'smooth' })
  // Remember how far down this page was, for the Back button.
  history.replaceState({ top: scrollY }, '')
  history.pushState(null, '', hrefFor(route))
  show(route)
}

export const useRoute = () =>
  useSyncExternalStore(
    (l) => (listeners.add(l), () => listeners.delete(l)),
    () => current,
    () => current,
  )
