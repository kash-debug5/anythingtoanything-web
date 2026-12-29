import '@fontsource-variable/hanken-grotesk'
import '@fontsource-variable/anybody/standard.css'
import '@fontsource/caveat/latin-600.css'
import '@fontsource/dancing-script/latin-600.css'
import '@fontsource/homemade-apple/latin-400.css'
import './styles/tokens.css'
import './styles/base.css'
import './styles/shell.css'
import './styles/home.css'
import './styles/tool.css'
import './styles/pages.css'
import { StrictMode, useEffect } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { App, isConvert, loadConvertView, loadToolView } from './App'
import { toolById } from './data/tools'
import { resume } from './lib/convert/isolate'
import { giveFiles } from './lib/store'
import { base, hrefFor, routeFrom } from './lib/router'

// Links from the app version look like /#merge-pdf. Send them to the real page.
const old = location.hash.slice(1)
if (routeFrom(location.pathname) === 'home' && toolById.has(old)) location.replace(hrefFor(old))

const route = routeFrom(location.pathname, location.search)
const root = document.getElementById('root')!

/** Carries out a press that came before the page could act on it. */
function Early() {
  useEffect(() => {
    const page = window as { ataEarly?: EventListener; ataPressed?: HTMLElement | null }
    if (page.ataEarly) removeEventListener('click', page.ataEarly, true)
    const pressed = page.ataPressed
    page.ataEarly = page.ataPressed = undefined
    if (pressed?.isConnected) pressed.click()
  }, [])
  return null
}
const app = (
  <StrictMode>
    <App />
    <Early />
  </StrictMode>
)

/** Takes over the markup made at build time. Anything else, such as an offline copy of another page, is drawn afresh. */
function start() {
  if (root.dataset.route === route) hydrateRoot(root, app)
  else {
    root.textContent = ''
    createRoot(root).render(app)
  }
}

// A job that needed this page to load again goes on where it was.
const waiting = resume(route).then((job) => job && giveFiles(job.files, job))
const view = toolById.has(route) || route.startsWith('run-') ? loadToolView() : isConvert(route) ? loadConvertView() : null
if (view) Promise.all([view, waiting]).then(start, start)
else start()

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  addEventListener('load', () => navigator.serviceWorker.register(`${base}sw.js`, { updateViaCache: 'none' }).catch(() => {}))
}
