import { ArrowLeftRight, Trash2, Workflow } from 'lucide-react'
import type { CSSProperties } from 'react'
import { Link } from '../components/Link'
import { Prose } from '../components/Prose'
import { ToolIcon } from '../components/ToolIcon'
import { stockStyle } from '../components/ToolCard'
import { articles, pricing, questions } from '../data/content'
import { nameOf } from '../data/formats'
import { stockFor } from '../data/stocks'
import { toolById } from '../data/tools'
import { bytes, count } from '../lib/format'
import { history, profile, workflows } from '../lib/store'

const banner = (title: string, stock: string) => (
  <div className="banner" style={{ background: stock }}>
    <h1 className="display wrap">{title}</h1>
  </div>
)

export function Article({ id }: { id: string }) {
  const { title, stock, updated, parts } = articles[id]
  return (
    <>
      {banner(title, stock)}
      <div className="wrap article">
        {parts.map(([heading, text]) => (
          <section key={heading}>
            <h2>{heading}</h2>
            <p>
              <Prose text={text} />
            </p>
          </section>
        ))}
        {updated && <p className="muted">Last updated {updated}</p>}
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
      {banner('Free', 'var(--pink)')}
      <div className="wrap price">
        <div className="price-say">
          <p className="lead">{pricing.lead}</p>
          <Link to="home" className="btn btn-main btn-big">
            Choose a tool
          </Link>
          <dl>
            {pricing.questions.map(([q, a]) => (
              <div key={q}>
                <dt>{q}</dt>
                <dd>
                  <Prose text={a} />
                </dd>
              </div>
            ))}
          </dl>
        </div>
        <section className="receipt" aria-labelledby="receipt">
          <h2 id="receipt" className="display">Your receipt</h2>
          <dl>
            {pricing.receipt.map(([what, cost]) => (
              <div key={what}>
                <dt>{what}</dt>
                <dd>{cost}</dd>
              </div>
            ))}
            <div className="receipt-total">
              <dt>Total</dt>
              <dd className="display">$0</dd>
            </div>
          </dl>
        </section>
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
                const made = j.tool.startsWith('convert:') && j.tool.slice(8)
                return (
                  <li key={j.id} style={tool ? stockStyle(tool) : made ? ({ '--stock': stockFor(made) } as CSSProperties) : undefined}>
                    {tool ? <ToolIcon tool={tool} size={36} /> : made ? <i className="swap-dot" aria-hidden="true"><ArrowLeftRight size={18} /></i> : <Workflow size={30} strokeWidth={1.75} aria-hidden="true" />}
                    <span>
                      <b>{tool?.name ?? (made ? `Convert to ${nameOf(made)}` : (flow?.name ?? 'Workflow'))}</b>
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
