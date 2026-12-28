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
import { StrictMode } from 'react'
import { createRoot, hydrateRoot } from 'react-dom/client'
import { App, loadToolView } from './App'
import { toolById } from './data/tools'
import { base, hrefFor, routeFrom } from './lib/router'

// Links from the app version look like /#merge-pdf. Send them to the real page.
const old = location.hash.slice(1)
if (routeFrom(location.pathname) === 'home' && toolById.has(old)) location.replace(hrefFor(old))

const route = routeFrom(location.pathname, location.search)
const root = document.getElementById('root')!
const app = (
  <StrictMode>
    <App />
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

if (toolById.has(route)) loadToolView().then(start, start)
else start()

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  addEventListener('load', () => navigator.serviceWorker.register(`${base}sw.js`).catch(() => {}))
}
