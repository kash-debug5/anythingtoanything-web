// Service worker template. vite.config.ts fills in the version and file list.
const VERSION = '__VERSION__'
const SHELL = /* __SHELL__ */ []
const SHELL_CACHE = `ata-shell-${VERSION}`
const RUNTIME_CACHE = 'ata-runtime-1'
// Some hosts send Vary: Origin, which would hide cached scripts from the page that needs them.
const ANY = { ignoreVary: true }

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('ata-') && k !== SHELL_CACHE && k !== RUNTIME_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

// The Office engine needs threads, which browsers allow only on pages that carry these two headers.
// The web host cannot send them, so they are added here, to pages and to the scripts they start.
function isolated(response) {
  if (!response || response.type === 'opaqueredirect' || response.type === 'error' || response.status === 0) return response
  const headers = new Headers(response.headers)
  headers.set('Cross-Origin-Opener-Policy', 'same-origin')
  headers.set('Cross-Origin-Embedder-Policy', 'require-corp')
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return

  // Pages: network first, so a new release shows up. Offline, the cached home page starts the
  // site and then draws whichever page the address asks for.
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then(isolated, async () => isolated((await caches.match('./', ANY)) ?? Response.error())))
    return
  }

  // Everything else: cache first. Engines, OCR and font data land in the runtime cache on first use.
  event.respondWith(
    caches.match(request, ANY).then(async (hit) => {
      if (hit) return isolated(hit)
      const response = await fetch(request)
      if (response.ok && response.status !== 206) {
        const copy = response.clone()
        // A full disk must not stop the page from getting its file.
        event.waitUntil(caches.open(RUNTIME_CACHE).then((c) => c.put(request, copy)).catch(() => {}))
      }
      return isolated(response)
    }),
  )
})
