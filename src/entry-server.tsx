import { renderToString } from 'react-dom/server'
import { App, isConvert } from './App'
import { factsFor, metaFor, pageRoutes } from './data/meta'
import { toolById } from './data/tools'
import { setServerRoute } from './lib/router'

export { factsFor, metaFor, pageRoutes }
export const isTool = (route: string) => toolById.has(route)
export { isConvert }

/** The page's markup, as scripts/prerender.mjs writes it into dist/. */
export function render(route: string) {
  setServerRoute(route)
  return renderToString(<App />)
}
