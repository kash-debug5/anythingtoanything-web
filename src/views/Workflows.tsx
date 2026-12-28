import { ArrowDown, ArrowUp, ChevronDown, Pencil, Play, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from '../components/Link'
import { OptionsPanel } from '../components/OptionsPanel'
import { ToolIcon } from '../components/ToolIcon'
import { stockStyle } from '../components/ToolCard'
import { toolById } from '../data/tools'
import { uid } from '../lib/format'
import { workflows, type Step, type Workflow } from '../lib/store'
import { canFollow, problemIn, stepOptions } from '../lib/workflow'

function Editor({ flow, onSave, onCancel }: { flow: Workflow; onSave: (f: Workflow) => void; onCancel: () => void }) {
  const [name, setName] = useState(flow.name)
  const [steps, setSteps] = useState<Step[]>(flow.steps)
  const [openStep, setOpenStep] = useState<string | null>(null)
  const issue = problemIn(steps) ?? (name.trim() ? null : 'Give the workflow a name')
  const following = canFollow(steps.at(-1))
  const move = (i: number, by: number) => {
    const next = [...steps]
    ;[next[i], next[i + by]] = [next[i + by], next[i]]
    setSteps(next)
  }
  return (
    <section className="flow-edit">
      <label className="field flow-name">
        Name
        <input className="control" value={name} onChange={(e) => setName(e.target.value)} placeholder="For example, Invoices" autoFocus />
      </label>
      <ol className="flow-steps">
        {steps.map((s, i) => {
          const tool = toolById.get(s.tool)!
          const open = openStep === s.id
          return (
            <li key={s.id} style={stockStyle(tool)}>
              <div className="flow-step">
                <ToolIcon tool={tool} size={44} />
                <b>{tool.name}</b>
                {tool.fields && (
                  <button className="btn btn-bare" aria-expanded={open} onClick={() => setOpenStep(open ? null : s.id)}>
                    Options <ChevronDown size={16} />
                  </button>
                )}
                <button className="icon-btn" disabled={!i} onClick={() => move(i, -1)} aria-label={`Move ${tool.name} earlier`}>
                  <ArrowUp size={18} />
                </button>
                <button className="icon-btn" disabled={i === steps.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${tool.name} later`}>
                  <ArrowDown size={18} />
                </button>
                <button className="icon-btn" onClick={() => setSteps(steps.filter((x) => x.id !== s.id))} aria-label={`Remove ${tool.name}`}>
                  <Trash2 size={18} />
                </button>
              </div>
              {open && tool.fields && (
                <div className="flow-options">
                  <OptionsPanel
                    fields={tool.fields}
                    options={stepOptions(s)}
                    onChange={(k, v) => !Array.isArray(v) && setSteps(steps.map((x) => (x.id === s.id ? { ...x, options: { ...x.options, [k]: v } } : x)))}
                  />
                </div>
              )}
            </li>
          )
        })}
      </ol>
      {following.length > 0 ? (
        <label className="btn btn-quiet flow-add">
          <Plus size={18} aria-hidden="true" /> {steps.length ? 'Add the next step' : 'Add the first step'}
          <select
            value=""
            aria-label="Add a step"
            onChange={(e) => {
              if (e.target.value) setSteps([...steps, { id: uid(), tool: e.target.value, options: {} }])
            }}
          >
            <option value="">Choose a tool</option>
            {following.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p className="muted">That is the last step. Nothing in ATA takes plain text as input.</p>
      )}
      <div className="flow-foot">
        <button className="btn btn-main" disabled={issue !== null} onClick={() => onSave({ ...flow, name: name.trim(), steps })}>
          Save workflow
        </button>
        <button className="btn btn-bare" onClick={onCancel}>Cancel</button>
        <p role="status">{issue}</p>
      </div>
    </section>
  )
}

export function Workflows() {
  const flows = workflows.use()
  const [editing, setEditing] = useState<Workflow | null>(null)
  if (editing) {
    return (
      <div className="wrap page">
        <h1 className="display">{flows.some((f) => f.id === editing.id) ? 'Edit workflow' : 'New workflow'}</h1>
        <Editor
          key={editing.id}
          flow={editing}
          onCancel={() => setEditing(null)}
          onSave={(f) => {
            workflows.set(flows.some((x) => x.id === f.id) ? flows.map((x) => (x.id === f.id ? f : x)) : [...flows, f])
            setEditing(null)
          }}
        />
      </div>
    )
  }
  return (
    <div className="wrap page">
      <div className="page-head">
        <h1 className="display">Workflows</h1>
        <button className="btn btn-main" onClick={() => setEditing({ id: uid().slice(0, 8), name: '', steps: [] })}>
          <Plus size={18} /> New workflow
        </button>
      </div>
      <p className="lead">A workflow is a chain of tools. Drop files on it once and every step runs in order.</p>
      <ul className="flows">
        {flows.map((f) => (
          <li key={f.id}>
            <h2>{f.name}</h2>
            <ol>
              {f.steps.map((s) => {
                const tool = toolById.get(s.tool)!
                return (
                  <li key={s.id} style={stockStyle(tool)}>
                    <ToolIcon tool={tool} size={44} />
                    {tool.name}
                  </li>
                )
              })}
            </ol>
            <div className="flows-foot">
              <Link to={`run-${f.id}`} className="btn btn-main">
                <Play size={18} /> Run
              </Link>
              <button className="btn btn-bare" onClick={() => setEditing(f)}>
                <Pencil size={18} /> Edit
              </button>
              <button className="icon-btn" onClick={() => workflows.set(flows.filter((x) => x.id !== f.id))} aria-label={`Delete ${f.name}`}>
                <Trash2 size={18} />
              </button>
            </div>
          </li>
        ))}
      </ul>
      {!flows.length && <p className="empty">You have no workflows yet. Create one to run several tools in a row.</p>}
    </div>
  )
}
