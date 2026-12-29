import { ChevronDown, CircleAlert, FilePlus, LayoutGrid, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Busy } from '../components/Busy'
import { ConvertPick, pairStyle } from '../components/ConvertPick'
import { FileName } from '../components/FileName'
import { FormatPicker } from '../components/FormatPicker'
import { OptionsPanel } from '../components/OptionsPanel'
import { ResultScreen } from '../components/ResultScreen'
import { FileSheet } from '../components/Thumb'
import { cannot, endingOf, formatById, likely, nameOf, optionsFor, pairOf, sharedTargets, slugOf, startOptions } from '../data/formats'
import { fileWord, qualityOf } from '../data/pairs'
import { stockFor } from '../data/stocks'
import type { Tool } from '../data/tools'
import type { Source } from '../lib/convert'
import { identify } from '../lib/convert/identify'
import { isolate } from '../lib/convert/isolate'
import { cached, firstDownload, needsOffice } from '../lib/convert/plan'
import { useWindowDrop } from '../lib/drop'
import { explain } from '../lib/engine'
import { bytes, count, uid } from '../lib/format'
import { navigate } from '../lib/router'
import { addHistory, takeFiles, type Handoff } from '../lib/store'
import type { Options, OptionValue, Progress, Result } from '../types'

interface Entry {
  id: string
  file: File
  /** A format id, or null for a type that ATA cannot read. */
  from: string | null
}
type Phase = { at: 'edit' } | { at: 'busy'; fraction: number; label?: string } | { at: 'done'; result: Result; to: string }

/** The Convert screen dresses up as a tool, so that the progress and result screens can be shared. */
const asTool = (to: string): Tool => {
  const name = nameOf(to)
  const made = fileWord(formatById.get(to)!)
  return {
    id: 'convert', name: 'Convert', blurb: '', category: 'from-pdf', accept: 'pdf', glyph: name.length > 5 ? to.toUpperCase() : name, stock: stockFor(to), workspace: 'files',
    action: 'Convert', busy: `Making your ${made}`, done: `Your ${made} is ready`,
    next: ['compress-pdf', 'merge-pdf', 'sign-pdf', 'protect-pdf', 'edit-pdf', 'jpg-to-pdf', 'word-to-pdf', 'excel-to-pdf', 'powerpoint-to-pdf'],
  }
}

export function ConvertView({ pair }: { pair?: [from: string, to: string] }) {
  const [entries, setEntries] = useState<Entry[]>([])
  const [preset, setPreset] = useState<[string, string] | undefined>(pair)
  /** What the person asked for. It is used wherever the files allow it. */
  const [wish, setWish] = useState<string | null>(pair?.[1] ?? null)
  const [changed, setChanged] = useState<Options>({})
  const [phase, setPhase] = useState<Phase>({ at: 'edit' })
  const [problem, setProblem] = useState('')
  const [picking, setPicking] = useState(false)
  const [open, setOpen] = useState(false)
  const [sampling, setSampling] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const runId = useRef(0)

  const froms = useMemo(() => [...new Set(entries.map((e) => e.from))], [entries])
  const targets = useMemo(() => sharedTargets(froms), [froms])
  const to = wish && targets.includes(wish) ? wish : targets.length ? (targets.includes(likely(froms[0])) ? likely(froms[0]) : targets[0]) : 'zip'
  const main = froms.find((f) => f && f !== to) ?? froms[0] ?? null
  const fields = useMemo(() => {
    const seen = new Set<string>()
    return froms.flatMap((f) => (f && f !== to ? optionsFor(f, to) : [])).filter((f) => !seen.has(f.key) && seen.add(f.key) && (f.key !== 'combine' || (entries.length > 1 && froms.every((x) => formatById.get(x ?? '')?.group === 'image'))))
  }, [froms, to, entries.length])
  const options = useMemo(() => ({ ...startOptions(fields), ...Object.fromEntries(Object.entries(changed).filter(([k]) => fields.some((f) => f.key === k))) }), [fields, changed])
  /** The likeliest few. The rest are one press away. */
  const short = useMemo(() => {
    const first = [...new Set([likely(froms[0] ?? null), ...targets])].filter((t) => targets.includes(t)).slice(0, 8)
    return first.includes(to) ? first : [to, ...first.slice(0, 7)]
  }, [targets, froms, to])
  const size = froms.map((f) => (f && f !== to ? firstDownload(f, to) : null)).sort((a, b) => parseInt(b ?? '0') - parseInt(a ?? '0'))[0]
  const [have, setHave] = useState(true)
  useEffect(() => {
    let live = true
    void Promise.all(froms.map((f) => (f && f !== to ? cached(f, to) : true))).then((all) => live && setHave(all.every(Boolean)))
    return () => {
      live = false
    }
  }, [froms, to, phase.at])

  const add = useCallback(async (files: File[]) => {
    const made = await Promise.all(files.map(async (file) => ({ id: uid(), file, from: await identify(file).catch(() => null) })))
    setProblem('')
    setEntries((now) => [...now, ...made])
    setPhase({ at: 'edit' })
    return made
  }, [])

  const start = async (list: Entry[], target: string, o: Options) => {
    const id = ++runId.current
    setProblem('')
    setPhase({ at: 'busy', fraction: 0 })
    window.scrollTo(0, 0)
    const floor = new Promise((r) => setTimeout(r, 650))
    const progress: Progress = (fraction, label) => id === runId.current && setPhase({ at: 'busy', fraction: Math.min(1, fraction), label })
    try {
      if (list.some((e) => e.from && needsOffice(e.from, target)) && !self.crossOriginIsolated) {
        progress(0, 'Getting ready. The page will load again by itself')
        await isolate({ route: pair ? slugOf(...pair) : 'convert', files: list.map((e) => e.file), to: target, options: o })
        if (id !== runId.current) return
      }
      const { convertAll } = await import('../lib/convert')
      const result = await convertAll(list.map((e): Source => ({ file: e.file, from: e.from ?? 'other' })), target, o, progress)
      await floor
      if (id !== runId.current) return
      setPhase({ at: 'done', result, to: target })
      addHistory({ tool: `convert:${target}`, files: list.map((e) => e.file.name).slice(0, 5), outputs: result.outputs.length, bytes: result.outputs.reduce((n, x) => n + x.blob.size, 0) })
    } catch (e) {
      if (id !== runId.current) return
      console.error(e)
      setProblem(explain(e))
      setPhase({ at: 'edit' })
    }
  }
  const cancel = async () => {
    runId.current++
    setPhase({ at: 'edit' })
    const { cancelAll } = await import('../lib/convert/engines')
    cancelAll()
  }

  // Files chosen on another screen, or a job that was waiting for the page to load again.
  useEffect(() => {
    const now: Handoff = takeFiles()
    if (now.to) setWish(now.to)
    if (now.from && now.to) setPreset([now.from, now.to])
    if (now.files.length) void add(now.files).then((made) => now.go && now.to && void start(made, now.to, now.options ?? {}))
    return () => void runId.current++
  }, [])

  const over = useWindowDrop((files) => phase.at === 'edit' && void add(files))
  const reset = () => {
    setEntries([])
    setWish(preset?.[1] ?? null)
    setChanged({})
    setProblem('')
    setPhase({ at: 'edit' })
  }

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

  if (phase.at === 'busy') return <Busy tool={asTool(to)} sheet={entries[0] && { file: entries[0].file, format: entries[0].from, to }} fraction={phase.fraction} label={phase.label} onCancel={cancel} />
  if (phase.at === 'done') return <ResultScreen tool={asTool(phase.to)} result={phase.result} onBack={() => setPhase({ at: 'edit' })} onReset={reset} onAgain={(files) => { reset(); setWish(null); void add(files) }} />

  if (!entries.length) {
    return (
      <ConvertPick
        pair={preset}
        onFiles={(files) => void add(files)}
        onPreset={(from, target) => {
          if (pairOf.has(slugOf(from, target))) return navigate(slugOf(from, target))
          setPreset([from, target])
          setWish(target)
          window.scrollTo(0, 0)
        }}
        sampling={sampling}
        onSample={async () => {
          setSampling(true)
          const { samplePhoto } = await import('../lib/sample')
          await add([await samplePhoto()])
          setSampling(false)
        }}
      >
        {alert}
        {veil}
      </ConvertPick>
    )
  }

  const unknown = entries.filter((e) => !e.from)
  const help = unknown.map((e) => cannot[endingOf(e.file.name)]).find(Boolean)
  const name = nameOf(to)
  const ready = entries.every((e) => e.from === to)

  return (
    <div className="ws" style={pairStyle(main ?? 'other', to)}>
      <div className="ws-main" data-kind="files">
        {alert}
        <div className="files-area">
          <ul className="files" data-one={entries.length === 1 || undefined}>
            {entries.map((e) => (
              <li key={e.id} className="file">
                <FileSheet file={e.file} format={e.from} />
                <div className="file-tools">
                  <button className="icon-btn" onClick={() => setEntries((all) => all.filter((x) => x.id !== e.id))} aria-label={`Remove ${e.file.name}`}>
                    <X size={18} />
                  </button>
                </div>
                <FileName name={e.file.name} className="file-name" />
                <p className="file-meta">
                  {e.from ? nameOf(e.from) : 'Type not known'}, {bytes(e.file.size)}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <aside className="side" data-open={open || undefined} aria-label="Conversion options">
        <div className="side-head side-pair">
          <h1>
            {froms.length === 1 && main ? nameOf(main) : count(entries.length, 'file')} to {name}
          </h1>
          <button className="icon-btn side-toggle side-change" aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? 'Close' : 'Change'} <ChevronDown size={20} />
          </button>
        </div>
        <div className="side-body">
          <button className="btn btn-quiet add-btn" onClick={() => input.current?.click()}>
            <FilePlus size={18} /> Add files <b>{entries.length}</b>
          </button>
          {unknown.length > 0 && (
            <p className="hint">
              {help
                ? `ATA cannot read ${endingOf(unknown[0].file.name).toUpperCase()} files. ${help}`
                : `ATA does not know the type of “${unknown[0].file.name}”, so it can only go into a ZIP.`}
            </p>
          )}
          {!unknown.length && froms.length > 1 && targets.length < 3 && <p className="hint">These types have little in common. Convert one type at a time to get more choices.</p>}
          <fieldset className="field">
            <legend>Turn {entries.length > 1 ? 'them' : 'it'} into</legend>
            <div className="tabs">
              {short.map((t) => (
                <label key={t} className="tab" style={{ '--stock': stockFor(t) } as CSSProperties} title={formatById.get(t)?.what}>
                  <input type="radio" name="to" checked={t === to} onChange={() => setWish(t)} />
                  <span>{nameOf(t)}</span>
                </label>
              ))}
              {targets.length > short.length && (
                <button className="tab tab-more" onClick={() => setPicking(true)}>
                  <LayoutGrid size={18} aria-hidden="true" /> All {targets.length}
                </button>
              )}
            </div>
            <small>{!main || main === to ? formatById.get(to)?.what : froms.length > 1 ? `${formatById.get(to)?.what}. The quality depends on each file’s own type.` : qualityOf(main, to)}</small>
          </fieldset>
          <OptionsPanel fields={fields} options={options} onChange={(k: string, v: OptionValue) => setChanged((o) => ({ ...o, [k]: v }))} />
        </div>
        <div className="side-foot">
          <p role="status">{ready ? `Already ${name}. Pick another type.` : size && !have ? `The first time, this gets ${size} and keeps it for later.` : ''}</p>
          <button className="btn btn-main btn-big" disabled={ready} onClick={() => void start(entries, to, options)}>
            Convert to {name}
          </button>
        </div>
      </aside>
      {picking && <FormatPicker title={`Turn ${froms.length === 1 && main ? nameOf(main) : 'them'} into`} ids={targets} value={to} onPick={setWish} onClose={() => setPicking(false)} />}
      <input
        ref={input}
        type="file"
        hidden
        multiple
        onChange={(e) => {
          const files = [...(e.target.files ?? [])]
          e.target.value = ''
          if (files.length) void add(files)
        }}
      />
      {veil}
    </div>
  )
}
