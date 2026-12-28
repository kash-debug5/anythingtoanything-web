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

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return

  // Pages: network first, so a new release shows up. Offline, the cached home page starts the
  // site and then draws whichever page the address asks for.
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () => (await caches.match('./', ANY)) ?? Response.error()))
    return
  }

  // Everything else: cache first. OCR and font data land in the runtime cache on first use.
  event.respondWith(
    caches.match(request, ANY).then(async (hit) => {
      if (hit) return hit
      const response = await fetch(request)
      if (response.ok) {
        const copy = response.clone()
        event.waitUntil(caches.open(RUNTIME_CACHE).then((c) => c.put(request, copy)))
      }
      return response
    }),
  )
})
