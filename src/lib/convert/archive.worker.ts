/// <reference lib="webworker" />
import SevenZip, { type SevenZipModule } from '7z-wasm'
import { serve, type Made } from './engines'

type Init = { init: true; wasm: ArrayBuffer }
type Run = { file: File; from: string; to: string; password?: string }

let wasm: ArrayBuffer
let last: string[] = []

async function fresh(): Promise<SevenZipModule> {
  last = []
  return SevenZip({ wasmBinary: wasm.slice(0), print: (t) => last.push(t), printErr: (t) => last.push(t) })
}
function run(zip: SevenZipModule, args: string[]) {
  try {
    zip.callMain(args)
  } catch (e) {
    const status = (e as { status?: number }).status
    // An encrypted list of files ends the engine with a bare number.
    if (status === undefined) throw typeof e === 'number' ? new Error(problem('This archive is damaged, or locked with a password. If it is locked, type the password under “Password”, then try again.')) : e
    if (status > 1) throw new Error(problem())
  }
  if (/^(ERROR|Can't open as archive|Archives with Errors)/m.test(last.join('\n'))) throw new Error(problem())
}
function problem(otherwise = 'This archive could not be converted.') {
  const text = last.join('\n')
  if (/password|encrypted/i.test(text)) return 'This archive is protected with a password. Type it under “Password”, then try again.'
  if (/open the file as|Can't open as archive|Cannot open/i.test(text)) return 'This archive is damaged, or it is not the type its name says.'
  if (/Unsupported Method/i.test(text)) return 'This archive uses a packing method that is not supported here.'
  if (/memory/i.test(text)) return 'This archive is too large to unpack in a browser tab.'
  return otherwise
}

const tarTypes: Record<string, string> = { 'tar.gz': 'gzip', 'tar.bz2': 'bzip2', 'tar.xz': 'xz' }

serve(async (m: Init | Run, progress) => {
  if ('init' in m) return void (wasm = m.wasm)
  const zip = await fresh()
  const { FS } = zip as unknown as { FS: { mkdir(p: string): void; mount(t: unknown, o: object, at: string): void; chdir(p: string): void; readdir(p: string): string[]; readFile(p: string): Uint8Array; stat(p: string): { mode: number; size: number }; isDir(mode: number): boolean; unlink(p: string): void; rename(a: string, b: string): void } }
  FS.mkdir('/in')
  FS.mkdir('/files')
  FS.mkdir('/out')
  const name = `file.${m.from}`
  FS.mount((zip as unknown as { WORKERFS: unknown }).WORKERFS, { blobs: [{ name, data: m.file }] }, '/in')
  // The empty password stops the engine from asking for one.
  run(zip, ['x', `/in/${name}`, '-o/files', '-y', `-p${m.password ?? ''}`])
  progress(0.4, 'Unpacking')
  const list = () => FS.readdir('/files').filter((f) => !/^\.\.?$/.test(f))
  // A .tar.gz opens as one .tar, which holds the files.
  let names = list()
  if (names.length === 1 && /^(t?gz|t?bz2?|t?xz|tar\..+|t?zst|z|taz|deb|rpm|cpio|lzma)$/i.test(m.from) && !FS.isDir(FS.stat(`/files/${names[0]}`).mode)) {
    const inner = names[0]
    const bytes = FS.readFile(`/files/${inner}`)
    const isTar = bytes.length > 262 && String.fromCharCode(...bytes.subarray(257, 262)) === 'ustar'
    if (isTar || /\.(cpio|tar)$/i.test(inner)) {
      FS.rename(`/files/${inner}`, '/out/inner')
      run(zip, ['x', '/out/inner', '-o/files', '-y', '-p'])
      FS.unlink('/out/inner')
      names = list()
    } else {
      // One packed file is named after its packing: "notes.txt.gz" holds "notes.txt".
      const own = m.file.name.replace(/\.[^.]+$/, '')
      if (own && own !== inner) FS.rename(`/files/${inner}`, `/files/${own.replace(/\//g, '_')}`)
    }
  }
  if (!names.length) throw new Error('This archive is empty.')
  progress(0.7, 'Packing')
  FS.chdir('/files')
  const pack = tarTypes[m.to]
  if (pack || m.to === 'tar') {
    run(zip, ['a', '-ttar', '/out/file.tar', '.', '-y'])
    if (pack) {
      run(zip, ['a', `-t${pack}`, `/out/file.${m.to}`, '/out/file.tar', '-mx=7', '-y'])
      FS.unlink('/out/file.tar')
    }
  } else run(zip, ['a', `-t${m.to}`, `/out/file.${m.to}`, '.', '-mx=7', '-y', ...(m.to === 'zip' ? ['-mcu=on'] : [])])
  return { name: `file.${m.to}`, data: new Uint8Array(FS.readFile(`/out/file.${m.to}`)) } satisfies Made
})
