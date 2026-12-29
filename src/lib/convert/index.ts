import { check, plainer } from './check'
import { endingOf, formatById, nameOf } from '../../data/formats'
import type { Item, Options, Output, Progress, Result } from '../../types'
import { explain } from '../engine'
import { count, stem } from '../format'
import type { Cell, Sheet } from './data'
import { Cancelled, EngineDown } from './engines'
import { identify } from './identify'
import { needsOffice } from './plan'

/* Picks the best way from one type to another. Each step loads its own code when first used. */

export interface Source {
  file: File
  /** A format id from data/formats. */
  from: string
}

const types: Record<string, string> = {
  pdf: 'application/pdf', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  doc: 'application/msword', xls: 'application/vnd.ms-excel', ppt: 'application/vnd.ms-powerpoint', odt: 'application/vnd.oasis.opendocument.text', ods: 'application/vnd.oasis.opendocument.spreadsheet', odp: 'application/vnd.oasis.opendocument.presentation',
  rtf: 'application/rtf', txt: 'text/plain', md: 'text/markdown', html: 'text/html', epub: 'application/epub+zip', csv: 'text/csv', tsv: 'text/tab-separated-values', json: 'application/json', xml: 'application/xml', zip: 'application/zip',
  jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif', svg: 'image/svg+xml', tiff: 'image/tiff', bmp: 'image/bmp', apng: 'image/png', jxl: 'image/jxl',
  mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime', mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', ogg: 'audio/ogg', flac: 'audio/flac', opus: 'audio/ogg', aac: 'audio/aac',
}
const extensions: Record<string, string> = { tgz: 'tar.gz', tbz: 'tar.bz2', txz: 'tar.xz' }
export const extOf = (to: string) => extensions[to] ?? to

const blobOf = (data: Blob | Uint8Array | string, to: string) => new Blob([data as BlobPart], { type: types[to] ?? 'application/octet-stream' })
const item = (file: File): Item => ({ id: file.name, file, name: file.name, kind: 'pdf', rotation: 0, state: 'ready', pageCount: 0 })
const part = (progress: Progress, from: number, to: number): Progress => (f, l) => progress(from + f * (to - from), l)

/* Documents */

/** LibreOffice reads simple CSS, so web pages are given a plain, printed look first. */
async function printable({ html, css: look }: { html: string; css?: string }, title: string, styled: boolean, o: Options = {}): Promise<File> {
  const short = { letter: [21.59, 27.94], legal: [21.59, 35.56] }[String(o.size)] ?? [21, 29.7]
  const [w, h] = o.orientation === 'landscape' ? [short[1], short[0]] : short
  /** The room between the margins, in CSS pixels. */
  const room = Math.floor(((w - 4) / 2.54) * 96)
  const sheet = `@page{size:${w}cm ${h}cm;margin:2cm}`
  if (styled) {
    const { dress } = await import('./dress')
    const made = await dress(html, look ?? '', room)
    return new File([`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${title.replace(/[<&]/g, ' ')}</title><style>${sheet}p,td,li{font-family:Carlito,sans-serif}</style></head><body${made.ground === '#ffffff' ? '' : ` bgcolor="${made.ground}"`}>${made.html}</body></html>`], `${title}.html`, { type: 'text/html' })
  }
  const doc = new DOMParser().parseFromString(html, 'text/html')
  await Promise.all(
    [...doc.querySelectorAll('img')].map(async (img) => {
      // Pictures wider than the page would run off its edge.
      const real = new Image()
      real.src = img.src
      await real.decode().catch(() => {})
      const wanted = Number(img.getAttribute('width')) || real.naturalWidth
      if (!wanted) return
      const w = Math.min(room, wanted)
      img.setAttribute('width', String(Math.round(w)))
      img.setAttribute('height', String(Math.round((w * real.naturalHeight) / real.naturalWidth)))
      img.removeAttribute('style')
    }),
  )
  for (const table of doc.querySelectorAll('table')) {
    const plain = table.classList.contains('mail')
    table.setAttribute('border', plain ? '0' : '1')
    table.setAttribute('cellspacing', '0')
    table.setAttribute('cellpadding', plain ? '2' : '5')
    if (!plain) table.setAttribute('bordercolor', '#b9bccb')
  }
  const css = sheet + 'body,p,li,td,th,div,blockquote{font-family:Carlito,Calibri,sans-serif;font-size:11pt}p{margin-top:0;margin-bottom:7pt;line-height:125%}li{line-height:125%}h1,h2,h3,h4,h5,h6{font-family:Carlito,Calibri,sans-serif;color:#15173a;margin-top:14pt;margin-bottom:5pt}h1{font-size:22pt}h2{font-size:17pt}h3{font-size:14pt}h4,h5,h6{font-size:12pt}pre,code,kbd,samp{font-family:Liberation Mono,Courier New,monospace;font-size:9pt}th{background:#eef0f7}'
  const page = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${title.replace(/[<&]/g, ' ')}</title><style>${css}</style></head><body>${doc.body.innerHTML}</body></html>`
  return new File([page], `${title}.html`, { type: 'text/html' })
}

/** A file's own ending where the engine tells kinds apart by it, such as .dotx or .xlsm. */
const officeEnding = (file: File, from: string) => {
  const end = endingOf(file.name)
  return formatById.get(from)?.ext.includes(end) && !/^(xlr|wri|sxw|sxi|sxc|dot|pot|xlt)$/.test(end) ? end : from
}
async function office(file: File, from: string, to: string, progress: Progress, save?: { onePage?: boolean }): Promise<File> {
  const { officeConvert, officeWorks, pdfOptions } = await import('./office')
  if (!officeWorks()) throw new EngineDown(noThreads)
  const data = await officeConvert(file, officeEnding(file, from), to, progress, { save: to === 'pdf' ? pdfOptions(save) : to === 'txt' ? 'UTF8' : '' }).catch((e) => {
    if (e instanceof Cancelled || e instanceof EngineDown) throw e
    throw new Error(/Cannot open/.test(String(e)) ? `“${file.name}” could not be opened. It may be damaged, or protected with a password.` : String((e as Error).message ?? e))
  })
  return new File([blobOf(data, to)], `${stem(file.name)}.${to}`, { type: types[to] })
}
export const noThreads = 'This conversion needs a feature that this browser has switched off, or that private windows do not allow. Try a normal window in Chrome, Edge, Firefox or Safari.'

const wordy = /^(docx|doc|odt|rtf)$/
/** These bring a look of their own. The rest get ours. */
const styled = /^(html|epub|eml|msg)$/
const reads = /^(html|md|txt|py|epub|mobi|azw3|fb2|eml|msg|ipynb)$/

async function pagesOf(file: File, from: string, progress: Progress) {
  const { readPages } = await import('./docs')
  return readPages(file, from, (to) => office(file, from, to, progress))
}
async function writePages(pages: import('./docs').Pages, to: string, name: string): Promise<Output[]> {
  const docs = await import('./docs')
  const one = (blob: Blob) => [{ name: `${name}.${to}`, blob }]
  if (to === 'html') return one(blobOf(docs.wholePage(pages), to))
  if (to === 'txt') return one(blobOf(docs.toPlain(pages), to))
  if (to === 'epub') return one(await docs.toEpub(pages))
  // Markdown cannot hold pictures, so they are saved next to it.
  const doc = new DOMParser().parseFromString(pages.html, 'text/html')
  const pictures: Output[] = []
  for (const img of doc.querySelectorAll('img')) {
    const m = /^data:image\/([\w+.-]+);base64,/.exec(img.getAttribute('src') ?? '')
    if (!m) continue
    const picture = { name: `${name} picture ${pictures.length + 1}.${{ jpeg: 'jpg', 'svg+xml': 'svg' }[m[1]] ?? m[1]}`, blob: await (await fetch(img.src)).blob() }
    pictures.push(picture)
    img.setAttribute('src', encodeURI(picture.name))
  }
  return [...one(blobOf(await docs.toMarkdownText({ ...pages, html: doc.body.innerHTML }), to)), ...pictures]
}

/** Any document, as a PDF. */
async function asPdf(file: File, from: string, o: Options, progress: Progress): Promise<File> {
  if (from === 'pdf') return file
  if (o.light) return lightPdf(file, from, progress)
  if (reads.test(from)) {
    const pages = await pagesOf(file, from, progress)
    return office(await printable(pages, stem(file.name), styled.test(from), o), 'html', 'pdf', progress)
  }
  if (/^(sheet|contacts)$/.test(formatById.get(from)?.group ?? '')) {
    const book = /^(xlsx)$/.test(from) ? file : await asWorkbook(file, from, part(progress, 0, 0.5), true)
    if (o.onePage) return office(book, 'xlsx', 'pdf', progress, { onePage: true })
    const { fitColumns } = await import('./data')
    const fitted = await fitColumns(book).catch(() => book)
    return office(new File([fitted], `${stem(file.name)}.xlsx`), 'xlsx', 'pdf', progress)
  }
  return office(file, from, 'pdf', progress)
}

/** Keeps the content of a file, but not all of its looks. For browsers that cannot run the Office engine. */
async function lightPdf(file: File, from: string, progress: Progress): Promise<File> {
  const { light } = await import('../engine/officeIn')
  const table = /^(sheet|contacts)$/.test(formatById.get(from)?.group ?? '')
  const engine = from === 'docx' ? light.word : from === 'pptx' ? light.powerpoint : table ? light.excel : reads.test(from) ? light.html : null
  if (!engine) throw new EngineDown(noThreads)
  const read = table && from !== 'xlsx' ? await asWorkbook(file, from, progress) : reads.test(from) ? new File([(await pagesOf(file, from, progress)).html], file.name) : file
  const made = await engine({ items: [item(read)], options: { size: 'a4', orientation: table ? 'landscape' : 'portrait' } } as never, progress)
  return new File([made.outputs[0].blob], `${stem(file.name)}.pdf`, { type: 'application/pdf' })
}

async function fromPdf(file: File, to: string, o: Options, progress: Progress, name = stem(file.name)): Promise<Result> {
  const job = { items: [item(file)], options: o, pages: [], marks: [], crop: { x: 0, y: 0, w: 1, h: 1 }, cropPage: 0, fields: {} }
  const named = (r: Result): Result => ({ ...r, text: undefined, outputs: r.outputs.map((x) => ({ ...x, name: `${name}.${endingOf(x.name)}` })) })
  const word = async (layout: unknown, p: Progress) => named(await (await import('../engine/faithful')).pdfToWord({ ...job, options: { layout } } as never, p))
  if (to === 'docx') return word(o.layout ?? 'auto', progress)
  if (wordy.test(to)) {
    const made = await word(o.layout ?? 'auto', part(progress, 0, 0.6))
    return { note: made.note, outputs: [{ name: `${name}.${to}`, blob: await office(new File([made.outputs[0].blob], 'file.docx'), 'docx', to, part(progress, 0.6, 1)) }] }
  }
  if (/^(html|epub|md|txt)$/.test(to)) {
    const { pdfToPages, leftOut } = await import('../engine/words')
    const { pages, note } = await pdfToPages(job as never, progress)
    const outputs = await writePages({ ...pages, title: name }, to, name)
    if (to === 'txt' && outputs[0].blob.size < 2) throw new Error('There is no text in this PDF. If it is a scan, run OCR first.')
    return { outputs, note: note && to === 'txt' ? leftOut : note }
  }
  if (to === 'pptx') return named(await (await import('../engine/faithful')).pdfToPowerpoint(job as never, progress))
  if (to === 'ppt' || to === 'odp') {
    const made = await (await import('../engine/faithful')).pdfToPowerpoint(job as never, part(progress, 0, 0.6))
    return { outputs: [{ name: `${name}.${to}`, blob: await office(new File([made.outputs[0].blob], 'file.pptx'), 'pptx', to, part(progress, 0.6, 1)) }] }
  }
  if (formatById.get(to)?.group === 'sheet') {
    const made = named(await (await import('../engine/officeOut')).pdfToExcel(job as never, part(progress, 0, 0.7)))
    if (to === 'xlsx') return made
    const [book] = made.outputs
    return { note: made.note, outputs: (await fromTable(new File([book.blob], `${name}.xlsx`), 'xlsx', to, {}, part(progress, 0.7, 1))).outputs }
  }
  const { drawPages } = await import('../engine/images')
  return { outputs: await drawPages(new Uint8Array(await file.arrayBuffer()), undefined, name, to, o, progress) }
}

async function fromDocument(file: File, from: string, to: string, o: Options, progress: Progress): Promise<Result> {
  const name = stem(file.name)
  const one = (blob: Blob, note?: string): Result => ({ outputs: [{ name: `${name}.${to}`, blob }], note })
  if (to === 'pdf') return one(await asPdf(file, from, o, progress))
  if (to === 'py') {
    const book = JSON.parse(await file.text()) as { cells: { cell_type: string; source: string | string[] }[] }
    const text = (s: string | string[]) => (Array.isArray(s) ? s.join('') : s)
    return one(blobOf(`${book.cells.map((c) => (c.cell_type === 'code' ? `# %%\n${text(c.source)}` : `# %% [markdown]\n${text(c.source).split('\n').map((l) => `# ${l}`.trimEnd()).join('\n')}`)).join('\n\n')}\n`, 'py'))
  }
  const slides = formatById.get(from)?.group === 'slides'
  if (/^(html|md|txt|epub)$/.test(to) && !slides) return { outputs: await writePages(await pagesOf(file, from, progress), to, name) }
  if (wordy.test(to) && !slides) {
    if (!reads.test(from)) return one(await office(file, from, to, progress))
    const pages = await pagesOf(file, from, progress)
    return one(await office(await printable(pages, name, styled.test(from), o), 'html', to, progress))
  }
  if (slides && /^(pptx|ppt|odp)$/.test(to)) return one(await office(file, from, to, progress))
  // Everything else starts from the printed pages.
  const pdf = await asPdf(file, from, o, part(progress, 0, 0.6))
  return fromPdf(pdf, to, slides && to === 'docx' ? { ...o, layout: 'same' } : o, part(progress, 0.6, 1), name)
}

/* Tables and data */

async function sheetsOf(file: File, from: string, progress: Progress): Promise<Sheet[]> {
  const data = await import('./data')
  const name = stem(file.name)
  if (from === 'csv' || from === 'tsv') return [{ name, rows: data.parseCsv(await data.readText(file), from === 'tsv' ? '\t' : undefined).map((r) => r.map(data.typed)) }]
  if (from === 'dbf') return [{ name, rows: await data.readDbf(file) }]
  if (from === 'vcf' || from === 'ics') {
    const { icsToRows, vcfToRows } = await import('./small')
    return [{ name, rows: (from === 'vcf' ? vcfToRows : icsToRows)(await data.readText(file)) }]
  }
  const book = from === 'xlsx' ? file : await office(file, from, 'xlsx', progress)
  const sheets = await data.readSheets(book).catch(() => {
    throw new Error(`“${file.name}” could not be read. It may be damaged, or protected with a password.`)
  })
  if (!sheets.length) throw new Error(`“${file.name}” has no filled cells.`)
  return sheets
}
/** A workbook that is really a web page inside is made into a true one first. */
async function asNamed(source: Source): Promise<Source> {
  if (!/^xlsx?$/.test(source.from) || !(await source.file.slice(0, 200).text()).replace(/^\ufeff/, '').trimStart().startsWith('<')) return source
  const { readText, tablesIn, writeSheets } = await import('./data')
  const sheets = tablesIn(await readText(source.file))
  if (!sheets.length) throw new Error(`“${source.file.name}” holds a web page, not a table.`)
  return { file: new File([await writeSheets(sheets)], `${stem(source.file.name)}.xlsx`), from: 'xlsx' }
}
async function asWorkbook(file: File, from: string, progress: Progress, lines = false): Promise<File> {
  if (/^(xls|xlsb|ods)$/.test(from)) return office(file, from, 'xlsx', progress)
  const { writeSheets } = await import('./data')
  return new File([await writeSheets(await sheetsOf(file, from, progress), lines)], `${stem(file.name)}.xlsx`)
}

async function fromTable(file: File, from: string, to: string, o: Options, progress: Progress): Promise<Result> {
  const data = await import('./data')
  const name = stem(file.name)
  const one = (blob: Blob, note?: string): Result => ({ outputs: [{ name: `${name}.${to}`, blob }], note })
  if (to === 'pdf') return one(await asPdf(file, from, o, progress))
  // Between workbook types, LibreOffice keeps formulas, colours and charts.
  if (/^(xls|ods)$/.test(to) || (to === 'xlsx' && /^(xls|xlsb|ods)$/.test(from))) {
    const straight = /^(xlsx|xls|xlsb|ods)$/.test(from)
    return one(await office(straight ? file : await asWorkbook(file, from, progress), straight ? from : 'xlsx', to, progress))
  }
  const sheets = await sheetsOf(file, from, progress)
  if (to === 'xlsx') return one(await data.writeSheets(sheets))
  const many = sheets.length > 1
  if (to === 'csv' || to === 'tsv') return { outputs: sheets.map((s) => ({ name: `${name}${many ? ` ${s.name}` : ''}.${to}`, blob: blobOf(`\ufeff${data.toCsv(s.rows, to === 'tsv' ? '\t' : ',')}`, to) })), note: many ? `A ${nameOf(to)} file holds one sheet, so each of the ${sheets.length} sheets has its own.` : undefined }
  if (to === 'vcf') return one(blobOf((await import('./small')).rowsToVcf(sheets[0].rows), to))
  if (to === 'html') return one(blobOf((await import('./docs')).wholePage({ title: name, html: sheets.map((s) => `${many ? `<h2>${s.name.replace(/</g, '&lt;')}</h2>` : ''}${data.tableHtml(s.rows)}`).join('\n') }), to))
  if (to === 'md') return one(blobOf(`${sheets.map((s) => `${many ? `## ${s.name}\n\n` : ''}${data.tableMd(s.rows)}`).join('\n\n')}\n`, to))
  const records = sheets.map((s) => [s.name, data.toRecords(s.rows)] as const)
  return one(blobOf(await data.writeData(many ? Object.fromEntries(records) : records[0][1], to), to))
}

async function fromData(file: File, from: string, to: string): Promise<Result> {
  const data = await import('./data')
  const name = stem(file.name)
  const value = await data.parseData(await data.readText(file), from)
  const one = (blob: Blob): Result => ({ outputs: [{ name: `${name}.${to}`, blob }] })
  if (!/^(csv|tsv|xlsx|html|md)$/.test(to)) return one(blobOf(await data.writeData(value, to), to))
  // An object that holds several lists is a workbook with several sheets.
  const lists = value && typeof value === 'object' && !Array.isArray(value) ? Object.entries(value) : []
  const sheets: Sheet[] = to === 'xlsx' && lists.length > 1 && lists.every(([, v]) => Array.isArray(v)) ? lists.map(([k, v]) => ({ name: k, rows: data.toRows(v) })) : [{ name, rows: data.toRows(value) }]
  if (!sheets.some((s) => s.rows.length > 1)) throw new Error(`“${file.name}” has no list of records to make a table from.`)
  return one(await writeTable(sheets, to, name))
}
async function writeTable(sheets: Sheet[], to: string, title: string): Promise<Blob> {
  const data = await import('./data')
  const [{ rows }] = sheets
  if (to === 'xlsx') return data.writeSheets(sheets)
  if (to === 'html') return blobOf((await import('./docs')).wholePage({ title, html: data.tableHtml(rows) }), to)
  if (to === 'md') return blobOf(`${data.tableMd(rows)}\n`, to)
  return blobOf(`\ufeff${data.toCsv(rows, to === 'tsv' ? '\t' : ',')}`, to)
}

/* Everything else */

async function fromImage(file: File, from: string, to: string, o: Options, progress: Progress): Promise<Result> {
  const name = stem(file.name)
  const one = (blob: Blob, note?: string): Result => ({ outputs: [{ name: `${name}.${to}`, blob }], note })
  if (from === 'emf') {
    const { cropToInk } = await import('./drawing')
    const pdf = await cropToInk(await office(file, endingOf(file.name) === 'wmf' ? 'wmf' : 'emf', 'pdf', part(progress, 0, 0.6)))
    if (to === 'pdf') return one(pdf)
    return fromPdf(new File([pdf], 'file.pdf'), to, { ...o, dpi: 300 }, part(progress, 0.6, 1), name)
  }
  if (from === 'svg' && to === 'pdf') {
    const { officeWorks } = await import('./office')
    if (officeWorks()) return one(await office(file, 'svg', 'pdf', progress))
  }
  if (to === 'pdf') return (await import('../engine/images')).imagesToPdf({ items: [item(file)], options: { ...o, combine: false } } as never, progress)
  const pictures = await import('./pictures')
  if (to === 'docx' || to === 'pptx') return one(await pictures.onPages(file, to, progress))
  if (to === 'txt') return one(blobOf(await pictures.readPicture(file, from, progress), to), 'Text recognition makes mistakes. Compare the result with the picture before you rely on it.')
  const moves = /^(gif|apng|webp)$/
  if (from === 'webp' && (to === 'apng' || formatById.get(to)?.group === 'video') && !(await pictures.isMoving(file))) throw new Error(`“${file.name}” does not move, so it cannot become a video or an animation. Turn it into a PNG instead.`)
  if (formatById.get(to)?.group === 'video' || (moves.test(from) && moves.test(to) && (from !== 'webp' || (await pictures.isMoving(file))) && !(from === 'gif' && to === 'webp' && !(await pictures.isMoving(file))))) {
    const { animate } = await import('./media')
    return one(blobOf(await animate(file, from, to, progress), to))
  }
  const made = await pictures.convertPicture(file, from, to, o, progress)
  return { ...made, outputs: made.outputs.map((x) => ({ ...x, blob: blobOf(x.blob, to) })) }
}

async function fromMedia(file: File, from: string, to: string, o: Options, progress: Progress): Promise<Result> {
  const media = await import('./media')
  const name = stem(file.name)
  const goal = formatById.get(to)!.group
  if (goal === 'audio') {
    const { made, note } = await media.toSound(file, to, o, progress)
    return { outputs: [{ name: `${name}.${to}`, blob: blobOf(made[0].data, to) }], note }
  }
  if (goal === 'video') {
    if (formatById.get(from)?.group === 'audio') return { outputs: [{ name: `${name}.${to}`, blob: blobOf((await media.soundToFilm(file, to, progress))[0].data, to) }], note: 'The sound plays over its cover, or over a plain card with its name.' }
    const { made, note } = await media.toFilm(file, to, o, progress)
    return { outputs: [{ name: `${name}.${to}`, blob: blobOf(made[0].data, to) }], note }
  }
  if (to === 'gif' || to === 'webp') {
    const blob = blobOf((await media.toMoving(file, to, o, progress))[0].data, to)
    return { outputs: [{ name: `${name}.${to}`, blob }], note: blob.size > 40e6 ? `Moving pictures get large quickly. For a smaller file, go back and set a length, a smaller width or fewer frames.${to === 'gif' ? ' MP4 looks better and takes a small part of the space.' : ''}` : undefined }
  }
  const made = await media.toFrames(file, to, o, progress)
  return { outputs: made.map((m, i) => ({ name: `${name} ${String(i + 1).padStart(String(made.length).length, '0')}.${to}`, blob: blobOf(m.data, to) })) }
}

async function fromComic(file: File, to: string, o: Options, progress: Progress): Promise<Result> {
  const name = stem(file.name)
  const { convertArchive } = await import('./archive')
  const head = new Uint8Array(await file.slice(0, 2).arrayBuffer())
  const zipped = head[0] === 0x50 && head[1] === 0x4b
  const zip = zipped ? new Uint8Array(await file.arrayBuffer()) : await convertArchive(file, { cbr: 'rar', cb7: '7z', cbt: 'tar' }[endingOf(file.name)] ?? 'rar', 'zip', part(progress, 0, 0.4))
  if (to === 'cbz' || to === 'zip') return { outputs: [{ name: `${name}.${to}`, blob: blobOf(zip, 'zip') }] }
  if (to === '7z') return { outputs: [{ name: `${name}.7z`, blob: blobOf(await convertArchive(new File([zip as BlobPart], 'file.zip'), 'zip', '7z', progress), '7z') }] }
  const { unzipSync } = await import('fflate')
  const pages = Object.entries(unzipSync(zip, { filter: (f) => /\.(jpe?g|png|webp|gif|avif|bmp|jxl)$/i.test(f.name) && !/(^|\/)(\.|__MACOSX)/.test(f.name) })).sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
  if (!pages.length) throw new Error(`There are no pictures in “${file.name}”.`)
  const files = pages.map(([path, data]) => new File([data as BlobPart], path.split('/').pop()!))
  if (to === 'pdf') return { outputs: (await (await import('../engine/images')).imagesToPdf({ items: files.map(item), options: { size: 'fit', combine: true } } as never, part(progress, 0.4, 1))).outputs.map((x) => ({ ...x, name: `${name}.pdf` })) }
  const out: Output[] = []
  for (const [i, page] of files.entries()) {
    const from = (await identify(page)) ?? 'jpg'
    const title = `${name} ${String(i + 1).padStart(String(files.length).length, '0')}`
    out.push({ name: `${title}.${to}`, blob: from === to ? page : (await fromImage(page, from, to, o, part(progress, i / files.length, (i + 1) / files.length))).outputs[0].blob })
  }
  return { outputs: out }
}

/** Converts one file. */
export async function convert(source: Source, to: string, o: Options, progress: Progress): Promise<Result> {
  try {
    source = await asNamed(source)
    if (to !== 'zip') await check(source.file, source.from)
    return await convertOne(source, to, o, progress)
  } catch (e) {
    if (e instanceof Cancelled) throw e
    if (!(e instanceof EngineDown) || !needsOffice(source.from, to)) throw plainer(e, source.file)
    const made = await convertOne(source, to, { ...o, light: true }, progress).catch(() => {
      throw e
    })
    return { ...made, note: ['The Office engine could not run in this browser, so this is a simpler version. The words are all there, but fonts and layout can differ. Try again on a computer, in a normal window, for the full version.', made.note].filter(Boolean).join(' ') }
  }
}
async function convertOne({ file, from }: Source, to: string, o: Options, progress: Progress): Promise<Result> {
  const name = stem(file.name)
  const group = formatById.get(from)?.group ?? 'other'
  const one = (data: Blob | Uint8Array | string, note?: string): Result => ({ outputs: [{ name: `${name}.${extOf(to)}`, blob: blobOf(data, to) }], note })
  if (from === 'cbz') return fromComic(file, to, o, progress)
  if (to === 'zip' && group !== 'archive') return one(await zipUp([file]))
  switch (group) {
    case 'pdf':
      return fromPdf(file, to, o, progress)
    case 'document':
    case 'slides':
    case 'ebook':
    case 'mail':
      return fromDocument(file, from, to, o, progress)
    case 'sheet':
    case 'contacts':
      return fromTable(file, from, to, o, progress)
    case 'data': {
      if (!/^(geojson|gpx|kml)$/.test(from)) return fromData(file, from, to)
      const { mapRows, readMap, writeMap } = await import('./maps')
      const places = await readMap(file, from)
      return to === 'csv' || to === 'xlsx' ? one(await writeTable([{ name, rows: mapRows(places) }], to, name)) : one(writeMap(places, to))
    }
    case 'image':
      return fromImage(file, from, to, o, progress)
    case 'video':
    case 'audio':
      return fromMedia(file, from, to, o, progress)
    case 'archive': {
      const { convertArchive } = await import('./archive')
      const end = endingOf(file.name)
      const base = name.replace(/\.tar$/i, '')
      return { outputs: [{ name: `${base}.${extOf(to)}`, blob: blobOf(await convertArchive(file, formatById.get(from)!.ext.includes(end) ? end : from, extOf(to), progress, String(o.password ?? '')), to) }] }
    }
    case 'subtitles': {
      const { readCues, writeCues } = await import('./small')
      const { readText } = await import('./data')
      const cues = readCues(await readText(file), from)
      if (to !== 'docx' && to !== 'pdf') return one(writeCues(cues, to))
      return fromDocument(new File([writeCues(cues, 'txt')], `${name}.txt`), 'txt', to, o, progress)
    }
    case 'font': {
      const { convertFont } = await import('./small')
      const made = await convertFont(file, to)
      return { outputs: [{ name: `${name}.${made.to}`, blob: new Blob([made.data], { type: `font/${made.to}` }) }], note: made.to !== to ? 'This font is drawn with PostScript curves, which only OTF can hold, so it was saved as OTF. It installs and works the same way.' : undefined }
    }
    default:
      return one(await zipUp([file]))
  }
}

async function zipUp(files: File[]): Promise<Uint8Array> {
  const { zip } = await import('fflate')
  const used = new Set<string>()
  const parts: Record<string, [Uint8Array, { mtime: number; level: 0 | 6 }]> = {}
  for (const file of files) {
    let name = file.name
    for (let n = 2; used.has(name); n++) name = file.name.replace(/(\.[^.]+)?$/, ` (${n})$1`)
    used.add(name)
    // These are packed already, so packing them again only takes time.
    const packed = /\.(jpe?g|png|webp|heic|avif|gif|mp[34]|mov|mkv|webm|m4a|zip|7z|rar|gz|docx|xlsx|pptx|epub)$/i.test(name)
    parts[name] = [new Uint8Array(await file.arrayBuffer()), { mtime: Math.min(Math.max(file.lastModified, 315619200000), 4354819199000), level: packed ? 0 : 6 }]
  }
  return new Promise((yes, no) => zip(parts, (e, data) => (e ? no(e) : yes(data))))
}

/** Converts a list of files. One that fails does not stop the others. */
export async function convertAll(sources: Source[], to: string, options: Options, progress: Progress): Promise<Result> {
  const name = (rest: number) => `${stem(sources[0].file.name)}${rest ? ` and ${rest} more` : ''}`
  if (to === 'zip' && sources.every((s) => s.from !== 'cbz' && formatById.get(s.from)?.group !== 'archive')) return { outputs: [{ name: `${name(sources.length - 1)}.zip`, blob: blobOf(await zipUp(sources.map((s) => s.file)), 'zip') }] }
  const drawn = sources.length > 1 && to === 'pdf' && options.combine !== false && sources.every((s) => formatById.get(s.from)?.group === 'image')
  const outputs: Output[] = []
  const notes = new Map<string, number>()
  const failed: [string, string][] = []
  for (const [i, source] of sources.entries()) {
    const label = sources.length > 1 ? `${i + 1} of ${sources.length}` : ''
    try {
      const made = source.from === to
        ? { outputs: [{ name: source.file.name, blob: source.file as Blob }] }
        : await convert(source, to, options, (f, l) => progress((i + Math.min(1, f)) / sources.length, [label, l].filter(Boolean).join(', ')))
      for (const x of made.outputs) {
        // “a.docx” and “a.xlsx” would both become “a.pdf”. The second says where it came from.
        const taken = (n: string) => outputs.some((y) => y.name.toLowerCase() === n.toLowerCase())
        const [front, end] = [x.name.slice(0, x.name.length - endingOf(x.name).length - 1), endingOf(x.name)]
        let own = x.name
        for (let n = 1; taken(own); n++) own = `${front} (${n === 1 ? endingOf(source.file.name) || 2 : n}).${end}`
        outputs.push({ ...x, name: own })
      }
      const note = (made as Result).note
      if (note) notes.set(note, (notes.get(note) ?? 0) + 1)
    } catch (e) {
      if (sources.length === 1 || e instanceof Cancelled) throw e
      failed.push([source.file.name, explain(e)])
    }
  }
  if (!outputs.length) throw new Error(failed[0][1])
  const note = [failed.length && `${count(failed.length, 'file')} could not be converted. ${failed.slice(0, 3).map(([n, why]) => (why.includes(n) ? why : `${n}: ${why}`)).join(' ')}`, ...notes.keys()].filter(Boolean).join(' ')
  if (drawn && outputs.length > 1) {
    const { PDFDocument } = await import('@cantoo/pdf-lib')
    const whole = await PDFDocument.create()
    for (const x of outputs) {
      const doc = await PDFDocument.load(await x.blob.arrayBuffer())
      for (const page of await whole.copyPages(doc, doc.getPageIndices())) whole.addPage(page)
    }
    return { outputs: [{ name: `${name(sources.length - 1)}.pdf`, blob: blobOf(await whole.save(), 'pdf') }], note: note || undefined }
  }
  return { outputs, note: note || undefined }
}

export { needsOffice }
export type { Cell }
