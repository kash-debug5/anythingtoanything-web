import { ArrowLeft, ArrowLeftRight, Check, Copy, Download, FileArchive, Lock, Plus, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { endingOf, formatById, formatOfName } from '../data/formats'
import { kindOf, toolById, type Tool } from '../data/tools'
import { bytes, count, stem } from '../lib/format'
import { inspect, makeItem } from '../lib/items'
import { closeDoc } from '../lib/pdfjs'
import { navigate } from '../lib/router'
import { giveFiles } from '../lib/store'
import type { Item, Output, Result } from '../types'
import { FileSheet, Thumb } from './Thumb'
import { FileName } from './FileName'
import { ToolIcon } from './ToolIcon'
import { stockStyle } from './ToolCard'

export function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  // Installed apps ignore a link that is not on the page.
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/** "WebP" rather than "WEBP", but the plain ending for names such as "Camera RAW". */
const downloadName = (file: string) => {
  const ending = endingOf(file).toUpperCase()
  const name = formatById.get(formatOfName(file) ?? '')?.name
  return name?.toUpperCase() === ending ? name : ending
}

async function saveZip(outputs: Output[], name: string) {
  const { default: JSZip } = await import('jszip')
  const zip = new JSZip()
  const used = new Map<string, number>()
  for (const o of outputs) {
    const n = used.get(o.name) ?? 0
    used.set(o.name, n + 1)
    zip.file(n ? o.name.replace(/(\.[^.]+)?$/, ` (${n + 1})$1`) : o.name, o.blob)
  }
  save(await zip.generateAsync({ type: 'blob' }), name)
}

function Preview({ output }: { output: Output }) {
  const [item, setItem] = useState<Item | null>(null)
  const file = useMemo(() => new File([output.blob], output.name, { type: output.blob.type }), [output])
  useEffect(() => {
    const kind = kindOf(file)
    if (kind !== 'pdf') return
    const made = makeItem(file, kind)
    let live = true
    inspect(made).then((p) => live && setItem({ ...made, ...p }))
    return () => {
      live = false
      closeDoc(made.id)
    }
  }, [file])
  if (item?.state === 'locked') {
    return (
      <div className="thumb">
        <div className="thumb-blank paper">
          <Lock size={48} strokeWidth={1.6} />
        </div>
      </div>
    )
  }
  return item ? <Thumb item={item} /> : <FileSheet file={file} format={formatOfName(output.name)} />
}

/** Plays the result, so it can be checked before it is saved. Hidden where the browser cannot play the type. */
function Player({ output }: { output: Output }) {
  const [url, setUrl] = useState('')
  const kind = formatById.get(formatOfName(output.name) ?? '')?.group
  useEffect(() => {
    if (kind !== 'video' && kind !== 'audio') return
    const made = URL.createObjectURL(output.blob)
    setUrl(made)
    return () => URL.revokeObjectURL(made)
  }, [output, kind])
  if (!url) return null
  return (
    <section className="player">
      <h2>{kind === 'video' ? 'Watch it' : 'Listen'}</h2>
      {kind === 'video' ? <video src={url} controls playsInline preload="metadata" onError={() => setUrl('')} /> : <audio src={url} controls preload="metadata" onError={() => setUrl('')} />}
    </section>
  )
}

export function ResultScreen({ tool, result, onBack, onReset, onAgain }: { tool: Tool; result: Result; onBack: () => void; onReset: () => void; onAgain?: (files: File[]) => void }) {
  const { outputs, before, note, text } = result
  const [copied, setCopied] = useState(false)
  const [zipping, setZipping] = useState(false)
  const total = outputs.reduce((n, o) => n + o.blob.size, 0)
  const saved = before ? Math.round((1 - total / before) * 100) : 0

  const next = useMemo(() => {
    const files = outputs.map((o) => new File([o.blob], o.name, { type: o.blob.type }))
    const kinds = new Set(files.map(kindOf))
    if (kinds.size !== 1) return { files, tools: [] }
    const [kind] = kinds
    return { files, tools: tool.next.map((id) => toolById.get(id)!).filter((t) => t.accept === kind && (files.length === 1 || t.multiple)) }
  }, [outputs, tool])

  const download = async () => {
    if (outputs.length === 1) return save(outputs[0].blob, outputs[0].name)
    setZipping(true)
    await saveZip(outputs, `ATA ${stem(tool.name)}.zip`)
    setZipping(false)
  }

  return (
    <div className="result" style={stockStyle(tool)}>
      <section className="result-top">
        <div className="result-sheets" data-many={outputs.length > 1 || undefined} aria-hidden="true">
          {outputs[0] ? <Preview output={outputs[0]} /> : <div className="thumb"><div className="thumb-blank paper" style={{ '--sheet': 'var(--aqua)' } as object} /></div>}
        </div>
        <div className="result-main">
          <h1 className="display">{tool.done}</h1>
          {before !== undefined && saved > 0 && (
            <div className="saving">
              <p>
                <b className="display">{saved}%</b> smaller
              </p>
              <div className="saving-bars">
                <span style={{ width: '100%' }}>{bytes(before)}</span>
                <span style={{ width: `${Math.max(4, 100 - saved)}%` }} data-after>
                  {bytes(total)}
                </span>
              </div>
            </div>
          )}
          {note && <p className="result-note">{note}</p>}
          <div className="result-actions">
            {outputs.length > 0 && (
              <button className="btn btn-main btn-big" onClick={download} disabled={zipping}>
                {outputs.length > 1 ? <FileArchive size={24} /> : <Download size={24} />}
                {zipping ? 'Packing files' : outputs.length > 1 ? `Download ${outputs.length} files` : `Download ${downloadName(outputs[0].name)}`}
              </button>
            )}
            <button className="btn btn-quiet result-side" onClick={onBack}>
              <ArrowLeft size={18} /> Change options
            </button>
            <button className="btn btn-quiet result-side" onClick={onReset}>
              <Plus size={18} /> New files
            </button>
          </div>
          {outputs.length === 1 && (
            <p className="result-file">
              {outputs[0].name}, {bytes(total)}
            </p>
          )}
        </div>
      </section>

      <div className="wrap result-more">
        {outputs.length === 1 && <Player output={outputs[0]} />}
        {text !== undefined && (
          <section className="text-out">
            <div className="text-head">
              <h2>{tool.id === 'summarize-pdf' ? 'Key points' : 'Text'}</h2>
              <button
                className="btn btn-quiet"
                onClick={async () => {
                  await navigator.clipboard.writeText(text)
                  setCopied(true)
                  setTimeout(() => setCopied(false), 1800)
                }}
              >
                {copied ? <Check size={18} /> : <Copy size={18} />} {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <pre tabIndex={0}>{text.length > 60_000 ? `${text.slice(0, 60_000)}\n\nThe rest is in the download.` : text}</pre>
          </section>
        )}
        {outputs.length > 1 && (
          <section>
            <h2>{count(outputs.length, 'file')}</h2>
            <ul className="outs">
              {outputs.slice(0, 100).map((o, i) => (
                <li key={i}>
                  <FileName name={o.name} />
                  <small>{bytes(o.blob.size)}</small>
                  <button className="icon-btn" onClick={() => save(o.blob, o.name)} aria-label={`Download ${o.name}`}>
                    <Download size={18} />
                  </button>
                </li>
              ))}
            </ul>
            {outputs.length > 100 && <p className="muted">Showing the first 100. The download has all of them.</p>}
          </section>
        )}
        {next.tools.length > 0 && (
          <section>
            <h2>Keep going with {outputs.length === 1 ? 'this file' : 'these files'}</h2>
            <div className="next">
              {next.tools.map((t) => (
                <button
                  key={t.id}
                  style={stockStyle(t)}
                  onClick={() => {
                    giveFiles(next.files)
                    navigate(t.id)
                  }}
                >
                  <ToolIcon tool={t} size={40} />
                  {t.name}
                </button>
              ))}
            </div>
          </section>
        )}
        {outputs.length > 0 && (
          <section>
            <h2>Turn {outputs.length === 1 ? 'it' : 'them'} into something else</h2>
            <button
              className="btn btn-quiet"
              onClick={() => {
                if (onAgain) return onAgain(next.files)
                giveFiles(next.files)
                navigate('convert')
              }}
            >
              <ArrowLeftRight size={18} /> Pick another format
            </button>
          </section>
        )}
        {outputs.length > 0 && (
          <p className="muted gone">
            <Trash2 size={16} aria-hidden="true" /> The result only exists in this tab. Closing the tab removes it.
          </p>
        )}
      </div>
    </div>
  )
}
