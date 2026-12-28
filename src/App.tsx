import { useEffect, useRef, useState, type ReactNode } from 'react'
import { DropChooser } from './components/DropChooser'
import { Finder } from './components/Finder'
import { Footer } from './components/Footer'
import { Header } from './components/Header'
import { Pick } from './components/Pick'
import { toolById } from './data/tools'
import { hrefFor, inBrowser, useRoute } from './lib/router'
import { workflows } from './lib/store'
import { workflowTool, runWorkflow } from './lib/workflow'
import { articles } from './data/content'
import { metaFor } from './data/meta'
import { Home } from './views/Home'
import { Article, Help, Me, NotFound, Pricing } from './views/Info'
import { Workflows } from './views/Workflows'

// PDF rendering is heavy, so it loads after the home page is up.
type View = typeof import('./views/ToolView').ToolView
let ToolView: View | undefined
export const loadToolView = () => import('./views/ToolView').then((m) => void (ToolView = m.ToolView))

export function App() {
  const route = useRoute()
  const [finding, setFinding] = useState(false)
  const main = useRef<HTMLElement>(null)
  const shown = useRef(route)
  const flows = workflows.use()
  const flow = route.startsWith('run-') ? flows.find((f) => `run-${f.id}` === route) : undefined
  const tool = toolById.get(route) ?? (flow && workflowTool(flow))

  useEffect(() => {
    const { title, description } = metaFor(route)
    document.title = flow ? `${flow.name} | ATA` : title
    document.querySelector('meta[name=description]')?.setAttribute('content', description)
    const canonical = document.querySelector<HTMLLinkElement>('link[rel=canonical]')
    if (canonical) canonical.href = new URL(hrefFor(route), canonical.href).href
    if (shown.current !== route) main.current?.focus({ preventScroll: true })
    shown.current = route
  }, [route, flow?.name])

  const [ready, setReady] = useState(Boolean(ToolView))
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (ready) return
    const load = () => loadToolView().then(() => setReady(true), () => setFailed(true))
    if (tool) return void load()
    const timer = setTimeout(load, 600)
    return () => clearTimeout(timer)
  }, [ready, Boolean(tool)])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest?.('input, textarea, select, [contenteditable]')
      if ((e.key === '/' && !typing) || (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey))) {
        e.preventDefault()
        if (!document.querySelector('dialog[open]')) setFinding(true)
      }
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [])

  const pages: Record<string, () => ReactNode> = { home: () => <Home />, workflows: () => <Workflows />, pricing: () => <Pricing />, help: () => <Help />, me: () => <Me /> }
  const view = tool ? (
    ToolView ? (
      <ToolView key={route} tool={tool} run={flow && runWorkflow(flow)} />
    ) : (
      <Pick tool={tool} guide={!flow} pending={inBrowser}>
        {failed && (
          <div className="alert" role="alert">
            <p>This tool could not load. Check your connection, then reload the page.</p>
          </div>
        )}
      </Pick>
    )
  ) : route in articles ? (
    <Article id={route} />
  ) : (
    (pages[route]?.() ?? <NotFound />)
  )

  return (
    <>
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); main.current?.focus() }}>
        Skip to content
      </a>
      <Header onFind={() => setFinding(true)} />
      <main ref={main} tabIndex={-1}>
        {view}
      </main>
      <Footer />
      {!tool && <DropChooser />}
      {finding && <Finder onClose={() => setFinding(false)} />}
    </>
  )
}
