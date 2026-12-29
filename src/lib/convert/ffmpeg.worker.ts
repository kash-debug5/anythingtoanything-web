/// <reference lib="webworker" />
import { serve, type Made } from './engines'

interface Core {
  FS: {
    mkdir(p: string): void
    mount(type: unknown, opts: object, at: string): void
    unmount(p: string): void
    readdir(p: string): string[]
    readFile(p: string): Uint8Array
    unlink(p: string): void
    writeFile(p: string, d: Uint8Array): void
    filesystems: { WORKERFS: unknown }
  }
  exec(...args: string[]): number
  ffprobe(...args: string[]): number
  reset(): void
  setLogger(f: (l: { message: string }) => void): void
  setProgress(f: (p: { progress: number }) => void): void
}
type Init = { init: true; script: string; wasm: ArrayBuffer }
type Probe = { probe: File }
type Run = { files: File[]; args: string[] }

let core: Core
let log: string[] = []

const mount = (files: File[]) => {
  // Files are read piece by piece from disk, so a long video is never held in memory twice.
  core.FS.mount(core.FS.filesystems.WORKERFS, { blobs: files.map((data, i) => ({ name: `${i}${/\.\w+$/.exec(data.name)?.[0] ?? ''}`, data })) }, '/in')
}
const clear = () => {
  core.reset()
  core.FS.unmount('/in')
  for (const f of core.FS.readdir('/out')) if (!/^\.\.?$/.test(f)) core.FS.unlink(`/out/${f}`)
}

serve(async (m: Init | Probe | Run, progress) => {
  if ('init' in m) {
    const { default: make } = await import(/* @vite-ignore */ m.script)
    const wasmURL = URL.createObjectURL(new Blob([m.wasm], { type: 'application/wasm' }))
    core = await make({ mainScriptUrlOrBlob: `${m.script}#${btoa(JSON.stringify({ wasmURL }))}` })
    URL.revokeObjectURL(wasmURL)
    core.setLogger(({ message }) => log.push(message))
    core.FS.mkdir('/in')
    core.FS.mkdir('/out')
    return
  }
  log = []
  mount('probe' in m ? [m.probe] : m.files)
  try {
    if ('probe' in m) {
      const name = core.FS.readdir('/in').find((f) => !f.startsWith('.'))!
      core.ffprobe('-v', 'error', '-print_format', 'json', '-show_streams', '-show_format', `/in/${name}`, '-o', '/out/probe.json')
      return new TextDecoder().decode(core.FS.readFile('/out/probe.json'))
    }
    core.setProgress(({ progress: p }) => progress(Math.max(0, Math.min(0.99, p || 0))))
    const code = core.exec('-hide_banner', '-nostdin', '-y', ...m.args)
    const out = core.FS.readdir('/out').filter((f) => !f.startsWith('.') && !f.startsWith('tmp'))
    if (code || !out.length) throw new Error(log.filter((l) => /error|invalid|unsupported|could not|unable|not /i.test(l)).slice(-2).join(' ') || 'This file could not be converted.')
    return out.sort().map((name): Made => ({ name, data: new Uint8Array(core.FS.readFile(`/out/${name}`)) }))
  } finally {
    clear()
  }
})
