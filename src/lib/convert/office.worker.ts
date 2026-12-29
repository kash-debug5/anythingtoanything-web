/// <reference lib="webworker" />
import { serve, type Made } from './engines'

/* LibreOffice, compiled to WebAssembly, driven through its LibreOfficeKit functions. */
interface Soffice {
  FS: { writeFile(p: string, d: Uint8Array | string): void; readFile(p: string): Uint8Array; unlink(p: string): void; mkdir(p: string): void; readdir(p: string): string[] }
  ENV?: Record<string, string>
  HEAPU8: Uint8Array
  calledRun?: boolean
  _malloc(n: number): number
  _free(p: number): void
  _libreofficekit_hook(path: number): number
  _lok_documentLoadWithOptions(kit: number, url: number, options: number): number
  _lok_documentSaveAs(doc: number, url: number, format: number, options: number): number
  _lok_documentDestroy(doc: number): void
  _lok_getError(kit: number): number
  _lok_enableSyncEvents(): void
}
type Init = { init: true; script: string; worker: string; wasm: ArrayBuffer; data: ArrayBuffer }
type Font = { font: string; bytes: ArrayBuffer }
type Convert = { bytes: ArrayBuffer; from: string; to: string; load?: string; save?: string }

let lib: Soffice
let kit = 0
const fonts: Font[] = []

/** Calls a function with C strings, then frees them. */
function withText<T>(texts: string[], call: (...p: number[]) => T): T {
  const at = texts.map((t) => {
    const b = new TextEncoder().encode(`${t}\0`)
    const p = lib._malloc(b.length)
    lib.HEAPU8.set(b, p)
    return p
  })
  try {
    return call(...at)
  } finally {
    at.forEach((p) => lib._free(p))
  }
}
function readText(p: number) {
  if (!p) return ''
  let end = p
  while (lib.HEAPU8[end]) end++
  return new TextDecoder().decode(lib.HEAPU8.slice(p, end))
}

async function init({ script, worker, wasm, data }: Init) {
  const wasmUrl = URL.createObjectURL(new Blob([wasm], { type: 'application/wasm' }))
  const code = await (await fetch(script)).text()
  await new Promise<void>((ready, fail) => {
    ;(self as unknown as { Module: object }).Module = {
      // The engine would also start its desktop program, on a second thread. The two then race, and often lock up.
      noInitialRun: true,
      mainScriptUrlOrBlob: script,
      locateFile: (path: string) => (path.includes('.worker.') ? worker : path.endsWith('.wasm') ? wasmUrl : new URL(path, script).href),
      getPreloadedPackage: () => data,
      print: () => {},
      printErr: () => {},
      onRuntimeInitialized: ready,
      onAbort: (why: string) => fail(new Error(`The Office engine stopped: ${why}`)),
    }
    // The engine is an ordinary script, and module workers have no importScripts.
    ;(0, eval)(code)
  })
  URL.revokeObjectURL(wasmUrl)
  lib = (self as unknown as { Module: Soffice }).Module
  if (lib.ENV) Object.assign(lib.ENV, { SAL_LOG: '-INFO-WARN', MAX_CONCURRENCY: '1' })
  for (const dir of ['/tmp', '/tmp/in', '/tmp/out']) {
    try {
      lib.FS.mkdir(dir)
    } catch {
      // Already there.
    }
  }
}

let aliases = ''

/** Fonts must be in place before the engine starts, since it lists them once. */
function begin() {
  if (kit) return
  for (const f of fonts) lib.FS.writeFile(`/instdir/share/fonts/truetype/${f.font}.ttf`, new Uint8Array(f.bytes))
  lib.FS.writeFile('/instdir/share/fonts/truetype/fc_local.conf', aliases)
  kit = withText(['/instdir/program'], (p) => lib._libreofficekit_hook(p))
  if (!kit) throw new Error('The Office engine could not start.')
  // Without this, files that ask for a redraw while they load wait for an event that never comes.
  lib._lok_enableSyncEvents()
}

function convert({ bytes, from, to, load = '', save = '' }: Convert): Made {
  begin()
  const input = `/tmp/in/file.${from}`
  const output = `/tmp/out/file.${to}`
  lib.FS.writeFile(input, new Uint8Array(bytes))
  let doc = 0
  try {
    doc = withText([`file://${input}`, load], (url, options) => lib._lok_documentLoadWithOptions(kit, url, options))
    if (!doc) throw new Error(`Cannot open: ${readText(lib._lok_getError(kit)) || 'unknown reason'}`)
    const ok = withText([`file://${output}`, to, save], (url, format, options) => lib._lok_documentSaveAs(doc, url, format, options))
    if (!ok) throw new Error(`Cannot save as ${to}: ${readText(lib._lok_getError(kit)) || 'unknown reason'}`)
    const data = new Uint8Array(lib.FS.readFile(output))
    if (!data.length) throw new Error(`Cannot save as ${to}: the result was empty`)
    return { name: `file.${to}`, data }
  } finally {
    if (doc) lib._lok_documentDestroy(doc)
    for (const f of [input, output]) {
      try {
        lib.FS.unlink(f)
      } catch {
        // Never written.
      }
    }
  }
}

serve((m: Init | Font | { aliases: string } | Convert) => ('init' in m ? init(m) : 'font' in m ? void fonts.push(m) : 'aliases' in m ? void (aliases = m.aliases) : convert(m)))
