import { ChevronDown, CircleAlert, FilePlus, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Busy } from '../components/Busy'
import { OptionsPanel } from '../components/OptionsPanel'
import { Pick } from '../components/Pick'
import { ResultScreen } from '../components/ResultScreen'
import { stockStyle } from '../components/ToolCard'
import { ToolIcon } from '../components/ToolIcon'
import { Compare, ComparePanel, useCompare } from '../components/workspaces/Compare'
import { Files, PasswordForm } from '../components/workspaces/Files'
import { Forms } from '../components/workspaces/Forms'
import { Organize, Pages } from '../components/workspaces/Pages'
import { StageCanvas } from '../components/workspaces/StageCanvas'
import { StagePanel } from '../components/workspaces/StagePanel'
import { useStage } from '../components/workspaces/useStage'
import { acceptAttr, defaultOptions, kindName, kindOf, type Tool } from '../data/tools'
import { isolate } from '../lib/convert/isolate'
import { useWindowDrop } from '../lib/drop'
import { explain, runTool } from '../lib/engine'
import { count, uid } from '../lib/format'
import { inspect, makeItem } from '../lib/items'
import { closeDoc } from '../lib/pdfjs'
import { addHistory, takeFiles } from '../lib/store'
import { useUndo } from '../lib/useUndo'
import type { Item, Job, Options, OptionValue, PageRef, Progress, Result } from '../types'

type Phase = { at: 'edit' } | { at: 'busy'; fraction: number; label?: string } | { at: 'done'; result: Result }

/** One screen for every tool: choose files, arrange and set options, run, take the result. */
export function ToolView({ tool, run }: { tool: Tool; run?: (job: Job, progress: Progress) => Promise<Result> }) {
  const [items, setItems] = useState<Item[]>([])
  const [options, setOptions] = useState<Options>(() => defaultOptions(tool))
  const [phase, setPhase] = useState<Phase>({ at: 'edit' })
  const [problem, setProblem] = useState('')
  const [sheetOpen, setSheetOpen] = useState(false)
  const [sampling, setSampling] = useState(false)
  const [fields, setFields] = useState<Job['fields']>({})
  const pages = useUndo<PageRef[]>([], tool.workspace === 'organize' && phase.at === 'edit')
  const stage = useStage(tool.id, tool.workspace === 'stage' && phase.at === 'edit')
  const compare = useCompare(tool.workspace === 'compare' ? items : [])
  const input = useRef<HTMLInputElement>(null)
  const open = useRef(new Set<string>())
  const runId = useRef(0)

  const kindMany = kindName[tool.accept][1]
  const limit = tool.workspace === 'compare' ? 2 : tool.multiple ? Infinity : 1

  const patch = (id: string, p: Partial<Item>) => setItems((all) => all.map((i) => (i.id === id ? { ...i, ...p } : i)))

  const look = useCallback(
    async (item: Item) => {
      const found = await inspect(item)
      if (!open.current.has(item.id)) return closeDoc(item.id)
      patch(item.id, found)
      if (found.state !== 'ready') return
      const n = found.pageCount!
      if (tool.workspace === 'organize') pages.change((now) => [...now, ...Array.from({ length: n }, (_, index) => ({ id: uid(), itemId: item.id, index, rotation: 0 }))], true)
      if (tool.id === 'split-pdf') {
        const half = Math.ceil(n / 2)
        setOptions((o) => ({ ...o, ranges: n > 1 ? [{ from: 1, to: half }, { from: half + 1, to: n }] : [{ from: 1, to: 1 }] }))
      }
    },
    [tool, pages.change],
  )

  const forget = (id: string) => {
    open.current.delete(id)
    closeDoc(id)
  }

  const add = useCallback(
    (files: File[]) => {
      const good = files.filter((f) => kindOf(f) === tool.accept)
      const bad = files.length - good.length
      const taken = good.slice(0, limit)
      const messages = []
      if (bad) messages.push(`${tool.name} works with ${kindMany}, so ${count(bad, 'other file')} ${bad === 1 ? 'was' : 'were'} left out.`)
      if (good.length > taken.length) messages.push(limit === 1 ? 'This tool takes one file at a time, so only the first was added.' : 'Compare takes two files, so only the first two were added.')
      setProblem(messages.join(' '))
      if (!taken.length) return
      const made = taken.map((f) => makeItem(f, tool.accept))
      made.forEach((i) => open.current.add(i.id))
      setItems((now) => {
        const keep = limit === 1 || now.length + made.length > limit ? (limit === 2 && now.length === 1 ? now : limit === Infinity ? now : []) : now
        now.filter((i) => !keep.includes(i)).forEach((i) => forget(i.id))
        return [...keep, ...made].slice(0, limit)
      })
      if (limit === 1) {
        stage.marks.change([])
        stage.setPage(0)
        setFields({})
        setOptions((o) => ('pages' in o ? { ...o, pages: '' } : o))
      }
      setPhase({ at: 'edit' })
      made.forEach((i) => void look(i))
    },
    [tool, limit, kindMany, look, stage.marks.change, stage.setPage],
  )

  // Files chosen on the home page, or passed on by the previous tool.
  useEffect(() => {
    const { files, options: chosen, go } = takeFiles()
    if (files.length) add(files)
    if (chosen) setOptions((o) => ({ ...o, ...chosen }))
    if (go) setGoing(true)
    const mine = open.current
    return () => {
      runId.current++
      mine.forEach(closeDoc)
    }
  }, [])

  const over = useWindowDrop((files) => phase.at === 'edit' && add(files))

  const remove = (id: string) => {
    forget(id)
    setItems((all) => all.filter((i) => i.id !== id))
    pages.change((now) => now.filter((p) => p.itemId !== id), true)
  }
  const unlock = (id: string, password: string) => {
    const item = items.find((i) => i.id === id)!
    const next = { ...item, password, state: 'loading' as const }
    patch(id, next)
    void look(next)
  }
  const reset = () => {
    items.forEach((i) => forget(i.id))
    setItems([])
    pages.change([], true)
    stage.marks.change([])
    setFields({})
    setOptions(defaultOptions(tool))
    setProblem('')
    setPhase({ at: 'edit' })
  }

  const job: Job = { items, options, pages: pages.now, marks: stage.marks.now, crop: stage.crop, cropPage: stage.page, fields }
  const locked = items.find((i) => i.state === 'locked')
  const broken = tool.id === 'repair-pdf' ? undefined : items.find((i) => i.state === 'broken')
  const blocked = items.some((i) => i.state === 'loading')
    ? 'Opening your files'
    : locked
      ? `Type the password for ${locked.name}`
      : broken
        ? `${broken.name} cannot be read. Remove it to continue.`
        : (tool.check?.(job) ?? null)

  const start = async () => {
    const id = ++runId.current
    setProblem('')
    setPhase({ at: 'busy', fraction: 0 })
    window.scrollTo(0, 0)
    // Long enough to see the sheet move, even when the work takes a moment.
    const floor = new Promise((r) => setTimeout(r, 650))
    try {
      const progress: Progress = (fraction, label) => id === runId.current && setPhase({ at: 'busy', fraction, label })
      // Office files need a page that is isolated. The first page of a first visit is not.
      if (/^(word|excel|powerpoint|html)$/.test(tool.accept) && !self.crossOriginIsolated) {
        progress(0, 'Getting ready. The page will load again by itself')
        await isolate({ route: tool.id, files: items.map((i) => i.file), options })
        if (id !== runId.current) return
      }
      const result = await (run ?? ((j, p) => runTool(tool.id, j, p)))(job, progress)
      await floor
      if (id !== runId.current) return
      setPhase({ at: 'done', result })
      if (result.outputs.length) addHistory({ tool: tool.id, files: items.map((i) => i.name).slice(0, 5), outputs: result.outputs.length, bytes: result.outputs.reduce((n, o) => n + o.blob.size, 0) })
    } catch (e) {
      console.error(e)
      if (id !== runId.current) return
      setProblem(explain(e))
      setPhase({ at: 'edit' })
    }
  }

  // A job that was waiting for the page to load again goes on once its files are open.
  const [going, setGoing] = useState(false)
  useEffect(() => {
    if (!going || blocked !== null || phase.at !== 'edit' || !items.length) return
    setGoing(false)
    void start()
  }, [going, blocked, items.length])

  const picker = (
    <input
      ref={input}
      type="file"
      hidden
      accept={acceptAttr[tool.accept]}
      multiple={limit > 1}
      capture={tool.id === 'scan-to-pdf' ? 'environment' : undefined}
      onChange={(e) => {
        const files = [...(e.target.files ?? [])]
        e.target.value = ''
        if (files.length) add(files)
      }}
    />
  )
  const choose = () => input.current?.click()
  const veil = over && (
    <div className="drop-veil" aria-hidden="true">
      <p className="display">Drop it here</p>
    </div>
  )
  const alert = problem && (
    <div className="alert" role="alert">
      <CircleAlert size={20} aria-hidden="true" />
      <p>{problem}</p>
      <button className="icon-btn" onClick={() => setProblem('')} aria-label="Dismiss">
        <X size={18} />
      </button>
    </div>
  )

  if (phase.at === 'busy') {
    const cancel = async () => {
      runId.current++
      setPhase({ at: 'edit' })
      ;(await import('../lib/convert/engines')).cancelAll()
    }
    return <Busy tool={tool} item={items[0]} fraction={phase.fraction} label={phase.label} onCancel={/^(word|excel|powerpoint|html)$/.test(tool.accept) ? cancel : undefined} />
  }
  if (phase.at === 'done') return <ResultScreen tool={tool} result={phase.result} onBack={() => setPhase({ at: 'edit' })} onReset={reset} />

  if (!items.length) {
    return (
      <Pick
        tool={tool}
        guide={!run}
        onFiles={add}
        sampling={sampling}
        onSample={async () => {
          setSampling(true)
          const { sampleFiles } = await import('../lib/sample')
          add(await sampleFiles(tool.id, tool.accept))
          setSampling(false)
        }}
      >
        {alert}
        {veil}
      </Pick>
    )
  }

  const one = items[0]
  const single = tool.workspace !== 'files' && tool.workspace !== 'organize' && tool.workspace !== 'compare'
  const waiting = single && one.state !== 'ready'
  const showAdd = tool.workspace !== 'compare' || items.length < 2

  return (
    <div className="ws" style={stockStyle(tool)}>
      <div className="ws-main" data-kind={tool.workspace}>
        {alert}
        {waiting ? (
          <div className="gate">
            {one.state === 'loading' ? (
              <p className="muted">Opening {one.name}</p>
            ) : one.state === 'locked' ? (
              <>
                <h2>{one.name} is locked</h2>
                <PasswordForm item={one} onPassword={(p) => unlock(one.id, p)} label="Password to open it" />
              </>
            ) : (
              <>
                <h2>{one.name} cannot be read</h2>
                <p>The file may be damaged. The Repair tool can often recover it.</p>
                <button className="btn btn-main" onClick={reset}>Choose another file</button>
              </>
            )}
          </div>
        ) : tool.workspace === 'files' ? (
          <Files tool={tool} items={items} options={options} onItems={(f) => setItems(f)} onRemove={remove} onPassword={unlock} />
        ) : tool.workspace === 'pages' ? (
          <Pages tool={tool} item={one} options={options} onPages={(text) => setOptions((o) => ({ ...o, pages: text }))} />
        ) : tool.workspace === 'organize' ? (
          <Organize items={items} pages={pages} />
        ) : tool.workspace === 'forms' ? (
          <Forms item={one} values={fields} onValues={setFields} />
        ) : tool.workspace === 'compare' ? (
          <Compare items={items} state={compare} onAdd={choose} />
        ) : (
          <StageCanvas
            toolId={tool.id}
            item={one}
            stage={stage}
            onImage={async (file) => {
              try {
                const { toCanvas } = await import('../lib/engine/core')
                const canvas = await toCanvas(file, 0, 2000)
                const src = canvas.toDataURL(file.type === 'image/png' || file.type === 'image/webp' ? 'image/png' : 'image/jpeg', 0.9)
                const w = 0.4
                stage.setTool('select')
                stage.add({ kind: 'image', src, x: 0.3, y: 0.3, w, h: (w * canvas.height * stage.size.w) / (canvas.width * stage.size.h) })
              } catch (e) {
                setProblem(explain(e))
              }
            }}
          />
        )}
      </div>
      <aside className="side" data-open={sheetOpen || undefined} aria-label={`${tool.name} options`}>
        <div className="side-head">
          <ToolIcon tool={tool} size={40} />
          <h1>{tool.name}</h1>
          <button className="icon-btn side-toggle" aria-expanded={sheetOpen} onClick={() => setSheetOpen(!sheetOpen)} aria-label="Options">
            <ChevronDown size={24} />
          </button>
        </div>
        <div className="side-body">
          {showAdd && (
            <button className="btn btn-quiet add-btn" onClick={choose}>
              <FilePlus size={18} /> {limit === 1 ? 'Change file' : `Add ${tool.accept === 'pdf' ? 'PDFs' : 'files'}`}
              {limit > 2 && <b>{items.length}</b>}
            </button>
          )}
          {tool.hint && <p className="hint">{tool.hint}</p>}
          {tool.workspace === 'compare' && <ComparePanel state={compare} />}
          {tool.workspace === 'stage' && !waiting && <StagePanel toolId={tool.id} item={one} stage={stage} />}
          {!waiting && tool.fields && <OptionsPanel fields={tool.fields} options={options} pageCount={one.pageCount} onChange={(k: string, v: OptionValue) => setOptions((o) => ({ ...o, [k]: v }))} />}
        </div>
        <div className="side-foot">
          <p role="status">{blocked}</p>
          <button className="btn btn-main btn-big" disabled={blocked !== null} onClick={start}>
            {tool.action}
          </button>
        </div>
      </aside>
      {picker}
      {veil}
    </div>
  )
}
