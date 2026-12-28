import { Check, Trash2, Workflow } from 'lucide-react'
import type { CSSProperties } from 'react'
import { Link } from '../components/Link'
import { ToolIcon } from '../components/ToolIcon'
import { stockStyle } from '../components/ToolCard'
import { articles, plans, questions } from '../data/content'
import { toolById } from '../data/tools'
import { bytes, count } from '../lib/format'
import { history, profile, workflows } from '../lib/store'

const banner = (title: string, stock: string) => (
  <div className="banner" style={{ background: stock }}>
    <h1 className="display wrap">{title}</h1>
  </div>
)

export function Article({ id }: { id: string }) {
  const { title, stock, parts } = articles[id]
  return (
    <>
      {banner(title, stock)}
      <div className="wrap article">
        {parts.map(([heading, text]) => (
          <section key={heading}>
            <h2>{heading}</h2>
            <p>{text}</p>
          </section>
        ))}
      </div>
    </>
  )
}

export function Help() {
  return (
    <>
      {banner('Questions and answers', 'var(--sky)')}
      <div className="wrap faq">
        {questions.map(([q, a]) => (
          <details key={q}>
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      </div>
    </>
  )
}

export function Pricing() {
  return (
    <>
      {banner('Pricing', 'var(--pink)')}
      <div className="wrap page">
        <p className="lead">Everything in ATA is free today. Plus and Team are placeholder plans that show where paid tiers would go. They cannot be bought.</p>
        <ul className="plans">
          {plans.map((p) => (
            <li key={p.name} style={{ '--stock': p.stock } as CSSProperties}>
              <h2>{p.name}</h2>
              <p>
                <b className="display">{p.price}</b> {p.per}
              </p>
              <ul>
                {p.points.map((t) => (
                  <li key={t}>
                    <Check size={18} aria-hidden="true" /> {t}
                  </li>
                ))}
              </ul>
              {p.action ? (
                <Link to={p.to} className="btn btn-main">
                  {p.action}
                </Link>
              ) : (
                <span className="plan-off">Example only</span>
              )}
            </li>
          ))}
        </ul>
      </div>
    </>
  )
}

export function Me() {
  const { name } = profile.use()
  const jobs = history.use()
  const flows = workflows.use()
  const when = (t: number) => new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
  return (
    <div className="wrap page">
      <h1 className="display">{name ? `Hello, ${name}` : 'My ATA'}</h1>
      <p className="lead">There is no account to create. This page keeps your settings in this browser only.</p>
      <div className="me">
        <section>
          <label className="field">
            Your name
            <input className="control" value={name} maxLength={60} autoComplete="name" onChange={(e) => profile.set({ name: e.target.value })} placeholder="Used when you type a signature" />
          </label>
          <h2>Workflows</h2>
          <ul className="me-flows">
            {flows.map((f) => (
              <li key={f.id}>
                <Link to={`run-${f.id}`}>{f.name}</Link>
              </li>
            ))}
          </ul>
          <Link to="workflows" className="btn btn-quiet">
            Manage workflows
          </Link>
        </section>
        <section>
          <div className="page-head">
            <h2>Recent jobs</h2>
            {jobs.length > 0 && (
              <button className="btn btn-bare" onClick={() => history.set([])}>
                <Trash2 size={18} /> Clear list
              </button>
            )}
          </div>
          {jobs.length ? (
            <ul className="jobs">
              {jobs.map((j) => {
                const tool = toolById.get(j.tool)
                const flow = flows.find((f) => `run-${f.id}` === j.tool)
                return (
                  <li key={j.id} style={tool && stockStyle(tool)}>
                    {tool ? <ToolIcon tool={tool} size={36} /> : <Workflow size={30} strokeWidth={1.75} aria-hidden="true" />}
                    <span>
                      <b>{tool?.name ?? flow?.name ?? 'Workflow'}</b>
                      <small>{j.files.join(', ')}</small>
                    </span>
                    <small>
                      {count(j.outputs, 'file')}, {bytes(j.bytes)}
                      <br />
                      {when(j.at)}
                    </small>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="muted">Jobs you run show up here, with file names and sizes. The files themselves are never kept.</p>
          )}
        </section>
      </div>
    </div>
  )
}

export function NotFound() {
  return (
    <div className="wrap page">
      <h1 className="display">Page not found</h1>
      <p className="lead">The link may be old, or the workflow it points to was deleted.</p>
      <Link to="home" className="btn btn-main">
        See all tools
      </Link>
    </div>
  )
}
