import type { Progress } from '../../types'
import fontList from '../../data/officeFonts.json'
import { Cancelled, EngineDown, Remote, fetchEngine, vendor, type Made } from './engines'
import OfficeWorker from './office.worker?worker'

/** The Office engine needs threads, which browsers allow only on an isolated page. See isolate.ts. */
export const officeWorks = () => typeof SharedArrayBuffer === 'function' && self.crossOriginIsolated === true

/** Fonts fetched only for files that ask for them, or that hold their letters. */
const packs = fontList.packs as Record<string, { name: string; styles: string[] }>
const scripts = (fontList.scripts as [id: string, name: string, from: string, letters: string][]).map(([id, , , letters]) => [id, new RegExp(`[${letters}]`, 'gu')] as const)
const weight = '(?: (?:Thin|ExtraLight|Light|Semilight|Medium|SemiBold|Semibold|ExtraBold|Black))?'
const plain = (name: string) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** Finds the names of a pack's font, and of fonts it stands in for, as files write them. */
const asked = Object.entries(packs).map(([id, { name }]) => {
  const names = [name, ...((fontList.like as Record<string, string[]>)[name] ?? [])].map(plain).join('|')
  return [id, new RegExp(`["'>;, ](?:${names})${weight}["'<;,]`), new RegExp(`(?:${names})`)] as const
})
let have = new Set<string>()

const office = new Remote(
  () => new OfficeWorker(),
  async (send, report) => {
    const [wasm, data] = await fetchEngine('office', ['soffice.wasm.gz', 'soffice.data.gz'], report)
    report(1, 'Starting the Office engine')
    await send({ init: true, script: vendor('office', 'soffice.js'), worker: vendor('office', 'soffice.worker.js'), wasm, data }, [wasm, data])
    const files = [...have].flatMap((id) => (packs[id]?.styles ?? ['Regular']).map((style) => `${id}-${style}`))
    await Promise.all(
      files.map(async (name) => {
        // Without a connection, a font that was never fetched is stood in for by another.
        const bytes = await fetch(vendor('office', `fonts/${name}.ttf`)).then((r) => (r.ok ? r.arrayBuffer() : null), () => null)
        if (bytes) await send({ font: name, bytes }, [bytes])
      }),
    )
    await send({ aliases: aliases() })
  },
)

/** Tells the engine which font to draw where a document names one that is not here. */
function aliases() {
  const xml = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;')
  const rule = (name: string, use: string, bold = false) => `<match target="pattern"><test name="family" qual="first" compare="eq"><string>${xml(name)}</string></test><edit name="family" mode="prepend_first" binding="strong"><string>${xml(use)}</string></edit>${bold ? '<edit name="weight" mode="assign"><const>bold</const></edit>' : ''}</match>`
  const heavy = ['SemiBold', 'Semibold', 'ExtraBold', 'Black']
  const light = ['Thin', 'ExtraLight', 'Light', 'Semilight', 'Medium']
  const own = Object.values(packs).map((p) => [p.name, p.name] as const)
  const stand = Object.entries(fontList.like).flatMap(([use, names]) => names.map((n) => [n, use] as const))
  const rules = [...own.filter(([n]) => !fontList.like[n as never]), ...own, ...stand].flatMap(([name, use]) => [...(name === use ? [] : [rule(name, use)]), ...light.map((w) => rule(`${name} ${w}`, use)), ...heavy.map((w) => rule(`${name} ${w}`, use, true))])
  // Any other font is drawn as a plain sans serif.
  return `<?xml version="1.0"?><!DOCTYPE fontconfig SYSTEM "urn:fontconfig:fonts.dtd"><fontconfig>${rules.join('')}${rule('Symbol', 'OpenSymbol')}${rule('Calibri', 'Carlito')}${rule('Cambria', 'Caladea')}${rule('Arial Narrow', 'Liberation Sans Narrow')}<match target="pattern"><edit name="family" mode="append_last" binding="strong"><string>Liberation Sans</string></edit></match></fontconfig>`
}

async function wantedFonts(bytes: ArrayBuffer, from: string) {
  // Zipped formats hold their words in XML parts. Older ones hold them as plain UTF-16 or bytes.
  const old = /^(doc|xls|ppt|dot|xlt|pot|xlr)$/.test(from)
  let text = ''
  if (/^(docx|xlsx|pptx|odt|ods|odp|docm|xlsm|pptm|dotx|xltx|potx|ppsx|ott|ots|otp|xlsb)$/.test(from)) {
    const { unzipSync, strFromU8 } = await import('fflate')
    try {
      const parts = unzipSync(new Uint8Array(bytes), { filter: (f) => /\.(xml|bin)$/.test(f.name) && !/vbaProject|printerSettings|oleObject/.test(f.name) && f.originalSize < 30e6 })
      text = Object.values(parts).map((p) => strFromU8(p)).join('')
    } catch {
      return []
    }
  } else if (from === 'rtf') text = new TextDecoder('latin1').decode(bytes).replace(/\\u(-?\d+)/g, (_, n) => String.fromCharCode((Number(n) + 65536) % 65536))
  else if (old) text = new TextDecoder('utf-16le').decode(bytes) + new TextDecoder('utf-16le').decode(bytes.slice(1)) + new TextDecoder('latin1').decode(bytes.slice(0, 20e6))
  else text = new TextDecoder().decode(bytes)
  // Chance bytes in the older formats look like letters, so a few are not enough there.
  const found = new Set(scripts.filter(([, letters]) => (text.match(letters)?.length ?? 0) > (old ? 400 : 0)).map(([id]) => id))
  if (found.has('ja') || found.has('ko')) found.delete('zh')
  for (const [id, quoted, bare] of asked) if ((old ? bare : quoted).test(text)) found.add(id)
  return [...found]
}

/** Converts with LibreOffice. `save` and `load` are its filter options. */
export async function officeConvert(file: Blob, from: string, to: string, progress: Progress, { save = '', load = '' } = {}): Promise<Uint8Array<ArrayBuffer>> {
  const wanted = await wantedFonts(await file.arrayBuffer(), from)
  if (wanted.some((l) => !have.has(l))) {
    // The engine lists its fonts when it starts, so a new one means a new start.
    have = new Set([...have, ...wanted])
    office.stop()
  }
  const go = async () => {
    const bytes = await file.arrayBuffer()
    return office.run<Made>({ bytes, from, to, save, load }, { transfer: [bytes], starting: (f, l) => progress(f * 0.6, l), limit: 180_000 })
  }
  progress(0.6, 'Laying out the pages')
  try {
    return (await go()).data
  } catch (e) {
    // Waiting just as long a second time would not help.
    if (/stopped responding/.test(String(e))) throw new Error('The Office engine got stuck on this file. It may be damaged. Open it in the app it was made with, save it again, then try that copy.')
    if (e instanceof Cancelled || e instanceof EngineDown || !/stopped|unexpectedly|abort|memory/i.test(String(e))) throw e
    // A crash leaves the engine unusable, so try once more with a fresh one.
    office.stop()
    try {
      return (await go()).data
    } catch (again) {
      if (again instanceof Cancelled || !/stopped|unexpectedly|abort|memory/i.test(String(again))) throw again
      office.stop()
      throw new EngineDown((again as Error).message)
    }
  }
}

const value = (type: string, v: string | number | boolean) => ({ type, value: String(v) })
/** PDF settings that keep pictures as they are: no shrinking, and no second round of JPEG. */
export const pdfOptions = ({ onePage = false, pdfa = false } = {}) =>
  JSON.stringify({
    Quality: value('long', 97),
    ReduceImageResolution: value('boolean', false),
    ExportBookmarks: value('boolean', true),
    UseTaggedPDF: value('boolean', true),
    ...(onePage ? { SinglePageSheets: value('boolean', true) } : {}),
    ...(pdfa ? { SelectPdfVersion: value('long', 2) } : {}),
  })
