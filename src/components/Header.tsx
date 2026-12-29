import { ChevronDown, Menu, Search, UserRound } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { categories, tools, toolById } from '../data/tools'
import { formats } from '../data/formats'
import { topPairs } from '../data/pairs'
import { useRoute } from '../lib/router'
import { profile } from '../lib/store'
import { PairLink } from './ConvertPick'
import { Dialog } from './Dialog'
import { Link } from './Link'
import { Logo } from './Logo'
import { ToolRow } from './ToolCard'

function Group({ id, onPick }: { id: string; onPick: () => void }) {
  const category = categories.find((c) => c.id === id)!
  return (
    <section>
      <h3>{category.name}</h3>
      <ul>
        {tools.filter((t) => t.category === id).map((t) => (
          <li key={t.id}>
            <ToolRow tool={t} onClick={onPick} />
          </li>
        ))}
      </ul>
    </section>
  )
}

export function Header({ onFind }: { onFind: () => void }) {
  const route = useRoute()
  const { name } = profile.use()
  const [open, setOpen] = useState<'convert' | 'all' | 'drawer' | null>(null)
  const ref = useRef<HTMLElement>(null)
  const close = () => setOpen(null)

  useEffect(close, [route])
  useEffect(() => {
    if (!open || open === 'drawer') return
    const away = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && close()
    const key = (e: KeyboardEvent) => e.key === 'Escape' && close()
    addEventListener('pointerdown', away)
    addEventListener('keydown', key)
    return () => {
      removeEventListener('pointerdown', away)
      removeEventListener('keydown', key)
    }
  }, [open])

  const menu = (id: 'convert' | 'all', label: string) => (
    <button className="nav-item" aria-expanded={open === id} onClick={() => setOpen(open === id ? null : id)}>
      {label}
      <ChevronDown size={16} aria-hidden="true" />
    </button>
  )

  return (
    <header className="header" ref={ref}>
      <div className="wrap header-row">
        <Link to="home" className="logo-link" aria-label="ATA home">
          <Logo />
        </Link>
        <nav aria-label="Main">
          {['merge-pdf', 'split-pdf', 'compress-pdf'].map((id) => (
            <Link key={id} to={id} className="nav-item" aria-current={route === id ? 'page' : undefined}>
              {toolById.get(id)!.name}
            </Link>
          ))}
          {menu('convert', 'Convert')}
          {menu('all', 'PDF tools')}
        </nav>
        <div className="header-end">
          <button className="finder-btn" onClick={onFind}>
            <Search size={18} aria-hidden="true" />
            <span>Find a tool</span>
            <kbd>/</kbd>
          </button>
          <Link to="me" className="btn btn-bare me-btn">
            <UserRound size={18} aria-hidden="true" />
            <span>{name || 'My ATA'}</span>
          </Link>
          <button className="icon-btn burger" aria-label="Open menu" onClick={() => setOpen('drawer')}>
            <Menu size={24} />
          </button>
        </div>
      </div>
      {open === 'convert' && (
        <div className="mega mega-convert">
          <section className="mega-pairs">
            <Link to="convert" className="mega-any" onClick={close}>
              <b className="display">Convert any file</b>
              <span>{formats.length} kinds of file, in and out</span>
            </Link>
            <div className="pairs">
              {topPairs.map((slug) => <PairLink key={slug} slug={slug} onClick={close} />)}
            </div>
          </section>
          <Group id="to-pdf" onPick={close} />
          <Group id="from-pdf" onPick={close} />
        </div>
      )}
      {open === 'all' && (
        <div className="mega wrap">
          {categories.map((c) => (
            <Group key={c.id} id={c.id} onPick={close} />
          ))}
        </div>
      )}
      {open === 'drawer' && (
        <Dialog title="Menu" onClose={close} className="drawer">
          <div className="drawer-links">
            <Link to="convert" onClick={close}>Convert any file</Link>
            <Link to="workflows" onClick={close}>Workflows</Link>
            <Link to="me" onClick={close}>{name || 'My ATA'}</Link>
            <Link to="pricing" onClick={close}>Pricing</Link>
            <Link to="help" onClick={close}>Help</Link>
          </div>
          {categories.map((c) => (
            <Group key={c.id} id={c.id} onPick={close} />
          ))}
        </Dialog>
      )}
    </header>
  )
}
