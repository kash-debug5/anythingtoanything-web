import { ArrowRight, Camera, Download, Search, Workflow as Flow } from 'lucide-react'
import { useState } from 'react'
import { Converter } from '../components/Converter'
import { PairLink } from '../components/ConvertPick'
import { searchTools } from '../components/Finder'
import { Link } from '../components/Link'
import { ToolCard } from '../components/ToolCard'
import { formats } from '../data/formats'
import { topPairs } from '../data/pairs'
import { tools, type CategoryId } from '../data/tools'
import { useInstall } from '../lib/install'

const pills: { id: string; label: string; has: CategoryId[] }[] = [
  { id: 'all', label: 'All', has: [] },
  { id: 'organize', label: 'Organize', has: ['organize'] },
  { id: 'optimize', label: 'Optimize', has: ['optimize'] },
  { id: 'convert', label: 'Convert', has: ['to-pdf', 'from-pdf'] },
  { id: 'edit', label: 'Edit', has: ['edit'] },
  { id: 'security', label: 'Security', has: ['security'] },
  { id: 'insights', label: 'Insights', has: ['insights'] },
]

/** The best-known jobs come first, then the rest in category order. */
const first = ['merge-pdf', 'split-pdf', 'compress-pdf', 'pdf-to-word', 'word-to-pdf', 'sign-pdf', 'edit-pdf', 'pdf-to-jpg', 'jpg-to-pdf', 'organize-pdf', 'watermark-pdf', 'protect-pdf']
const ordered = [...first.map((id) => tools.find((t) => t.id === id)!), ...tools.filter((t) => !first.includes(t.id))]

export function Home() {
  const [pill, setPill] = useState('all')
  const [query, setQuery] = useState('')
  const install = useInstall()
  const has = pills.find((p) => p.id === pill)!.has
  const pool = query.trim() ? searchTools(query) : ordered
  const shown = pool.filter((t) => !has.length || has.includes(t.category))

  return (
    <>
      <Converter />

      <section className="wrap popular" aria-labelledby="popular-title">
        <h2 id="popular-title" className="display">Popular conversions</h2>
        <div className="pairs">
          {topPairs.map((slug) => (
            <PairLink key={slug} slug={slug} />
          ))}
          <Link to="convert" className="pair pair-all">All {formats.length} formats</Link>
        </div>
      </section>

      <section className="wrap tools-section" aria-labelledby="tools-title">
        <div className="tools-head">
          <h2 id="tools-title" className="display">Work on a PDF</h2>
          <label className="search">
            <Search size={18} aria-hidden="true" />
            <span className="sr">Filter tools</span>
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter tools" />
          </label>
        </div>
        <div className="pills" role="group" aria-label="Tool categories">
          {pills.map((p) => (
            <button key={p.id} aria-pressed={pill === p.id} onClick={() => setPill(p.id)}>
              {p.label}
            </button>
          ))}
          <Link to="workflows">Workflows</Link>
        </div>
        <div className="grid" aria-live="polite">
          {shown.map((t) => (
            <ToolCard key={t.id} tool={t} />
          ))}
          {pill === 'all' && !query && (
            <Link to="workflows" className="card card-flow">
              <Flow size={40} strokeWidth={1.6} aria-hidden="true" />
              <h3>Build a workflow</h3>
              <p>Chain the tools you use together and run them in one go.</p>
              <ArrowRight size={22} aria-hidden="true" />
            </Link>
          )}
        </div>
        {!shown.length && (
          <p className="empty">
            Nothing matches “{query}” here.{' '}
            <button className="text-btn" onClick={() => { setQuery(''); setPill('all') }}>
              Show all tools
            </button>
          </p>
        )}
      </section>

      <section className="wrap ways" aria-labelledby="ways-title">
        <h2 id="ways-title" className="display">Work your way</h2>
        <div className="ways-grid">
          <Link to="workflows" className="way" style={{ background: 'var(--lilac)' }}>
            <div className="way-art way-flow" aria-hidden="true">
              <i style={{ background: 'var(--pink)' }} />
              <i style={{ background: 'var(--canary)' }} />
              <i style={{ background: 'var(--mint)' }} />
            </div>
            <h3>Run several tools at once</h3>
            <p>Save a workflow such as merge, number, compress. Then drop files on it whenever you need it.</p>
            <span className="way-go">Build a workflow <ArrowRight size={18} /></span>
          </Link>
          <Link to="scan-to-pdf" className="way" style={{ background: 'var(--aqua)' }}>
            <div className="way-art way-scan" aria-hidden="true">
              <i />
              <Camera size={40} strokeWidth={1.6} />
            </div>
            <h3>Scan with your phone</h3>
            <p>Open ATA on your phone, photograph the page and get a flat, clean PDF.</p>
            <span className="way-go">Scan to PDF <ArrowRight size={18} /></span>
          </Link>
          <Link
            to="help"
            className="way"
            style={{ background: 'var(--canary)' }}
            onClick={(e) => {
              if (!install.ready) return
              e.preventDefault()
              install.ask()
            }}
          >
            <div className="way-art way-app" aria-hidden="true">
              <i />
              <Download size={40} strokeWidth={1.6} />
            </div>
            <h3>Keep it on your desktop</h3>
            <p>Install ATA as an app. After the first visit it opens and works without a connection.</p>
            <span className="way-go">{install.ready ? 'Install ATA' : 'How to install'} <ArrowRight size={18} /></span>
          </Link>
        </div>
      </section>

      <section className="stay">
        <div className="wrap stay-in">
          <h2 className="display">Your files never leave the room</h2>
          <div>
            <p>
              Most file sites upload your document, change it on a server and send it back. ATA does the work inside this browser tab instead. There is
              no upload, no queue and no copy left somewhere else.
            </p>
            <Link to="security" className="btn btn-main">See how files are handled</Link>
          </div>
        </div>
      </section>
    </>
  )
}
