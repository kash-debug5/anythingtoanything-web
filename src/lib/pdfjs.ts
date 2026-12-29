import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import type { Item } from '../types'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl
const vendor = (folder: string) => new URL(`${import.meta.env.BASE_URL}vendor/pdfjs/${folder}/`, location.href).href

export type Doc = pdfjs.PDFDocumentProxy
const docs = new Map<string, Promise<Doc>>()

export const openBytes = (data: Uint8Array, password?: string) =>
  pdfjs.getDocument({
    data,
    password,
    cMapUrl: vendor('cmaps'),
    standardFontDataUrl: vendor('standard_fonts'),
    wasmUrl: vendor('wasm'),
    iccUrl: vendor('iccs'),
    // Font names, which tell bold from regular and let converted files keep their fonts.
    fontExtraProperties: true,
  }).promise

/** Opens an item's PDF once and keeps it until closeDoc. */
export function openDoc(item: Pick<Item, 'id' | 'file' | 'password'>): Promise<Doc> {
  let doc = docs.get(item.id)
  if (!doc) {
    doc = item.file.arrayBuffer().then((b) => openBytes(new Uint8Array(b), item.password))
    docs.set(item.id, doc)
    doc.catch(() => docs.delete(item.id))
  }
  return doc
}

export function closeDoc(id: string) {
  docs.get(id)?.then((d) => d.loadingTask.destroy(), () => {})
  docs.delete(id)
  for (const [key, url] of thumbs) {
    if (!key.startsWith(id)) continue
    url.then(URL.revokeObjectURL, () => {})
    thumbs.delete(key)
  }
}

export const isPasswordError = (e: unknown) => (e as Error)?.name === 'PasswordException'

/** Draws a page. `scale` 1 is 72 dpi. */
export async function renderPage(doc: Doc, index: number, scale: number, forms = true, most = 16_000_000): Promise<HTMLCanvasElement> {
  const page = await doc.getPage(index + 1)
  // Browsers refuse canvases past about 16 megapixels on phones.
  const base = page.getViewport({ scale })
  const limit = Math.min(1, Math.sqrt(most / (base.width * base.height)))
  const viewport = limit < 1 ? page.getViewport({ scale: scale * limit }) : base
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(viewport.width))
  canvas.height = Math.max(1, Math.round(viewport.height))
  await page.render({ canvas, viewport, annotationMode: forms ? pdfjs.AnnotationMode.ENABLE : pdfjs.AnnotationMode.DISABLE }).promise
  return canvas
}

export const toBlob = (canvas: HTMLCanvasElement, type = 'image/jpeg', quality = 0.85) =>
  new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('This page is too large to draw.'))), type, quality))

const thumbs = new Map<string, Promise<string>>()
let running = 0
const waiting: (() => void)[] = []
async function slot<T>(work: () => Promise<T>): Promise<T> {
  if (running >= 3) await new Promise<void>((go) => waiting.push(go))
  running++
  try {
    return await work()
  } finally {
    running--
    waiting.shift()?.()
  }
}

/** A small picture of a page, as an object URL. Cached per item and page. */
export function thumbnail(item: Item, index: number, width = 260): Promise<string> {
  const key = `${item.id}:${index}`
  let url = thumbs.get(key)
  if (!url) {
    url = slot(async () => {
      const doc = await openDoc(item)
      const page = await doc.getPage(index + 1)
      const canvas = await renderPage(doc, index, width / page.getViewport({ scale: 1 }).width)
      return URL.createObjectURL(await toBlob(canvas))
    })
    thumbs.set(key, url)
    url.catch(() => thumbs.delete(key))
  }
  return url
}

export interface Line {
  text: string
  x: number
  y: number
  size: number
  bold: boolean
  cells: { text: string; x: number; end: number }[]
}

/** Bullets from the Symbol and Wingdings fonts, as ordinary characters. */
export const symbols: Record<string, string> = { '\uf0b7': '•', '\uf0a7': '▪', '\uf0d8': '➢', '\uf0fc': '✓', '\uf076': '❖', '\uf0a8': '□', '\uf06f': '□', '\uf0e0': '→', '\uf02d': '–', '\ue00c': '•', '\ufffe': '•' }
const plain = (text: string) => text.replace(/[\uf000-\uf0ff\ue00c\ufffe]/g, (c) => symbols[c] ?? '•')
/** A bullet or a number that stands before the words of a list item. */
const marker = /^([•◦▪‣●○■□➢✓❖–-]|\(?\d{1,3}[.)]|\(?[a-z][.)])$/i

/** The part of a text run that a link covers, from share to share of its length. */
export function wordsUnder(text: string, from: number, to: number): [number, number] {
  let a = Math.max(0, Math.round(from * text.length))
  let b = Math.min(text.length, Math.round(to * text.length))
  // Link boxes are drawn loosely, so settle on whole words.
  while (a > 0 && a < text.length && /\S/.test(text[a]) && /\S/.test(text[a - 1])) a--
  while (b > 0 && b < text.length && /\S/.test(text[b]) && /\S/.test(text[b - 1])) b++
  while (/\s/.test(text[a] ?? '')) a++
  while (/\s/.test(text[b - 1] ?? '')) b--
  return [a, b]
}
/** A page's text as lines, top to bottom. Cells split where there is a wide gap. */
export async function readLines(doc: Doc, index: number): Promise<Line[]> {
  const page = await doc.getPage(index + 1)
  const view = page.getViewport({ scale: 1 })
  const { items } = await page.getTextContent()
  const bits = items.flatMap((i) => {
    if (!('str' in i) || !i.str.trim()) return []
    const m = pdfjs.Util.transform(view.transform, i.transform)
    const size = Math.hypot(m[2], m[3]) || i.height || 10
    return [{ text: plain(i.str), x: m[4], y: m[5], w: i.width, size, bold: /bold|black|heavy/i.test(i.fontName + (page.commonObjs.has(i.fontName) ? page.commonObjs.get(i.fontName)?.name : '')) }]
  })
  bits.sort((a, b) => a.y - b.y || a.x - b.x)
  const rows: (typeof bits)[] = []
  for (const bit of bits) {
    const row = rows.find((r) => Math.abs(r[0].y - bit.y) < Math.min(r[0].size, bit.size) * 0.45)
    if (row) row.push(bit)
    else rows.push([bit])
  }
  return rows.map((row) => {
    row.sort((a, b) => a.x - b.x)
    const cells: Line['cells'] = []
    for (const bit of row) {
      const last = cells.at(-1)
      const gap = last ? bit.x - last.end : 0
      if (!last || gap > bit.size * 1.1) cells.push({ text: bit.text, x: bit.x, end: bit.x + bit.w })
      else {
        last.text += (gap > bit.size * 0.12 && !last.text.endsWith(' ') && !bit.text.startsWith(' ') ? ' ' : '') + bit.text
        last.end = bit.x + bit.w
      }
    }
    // The gap after a bullet is part of the list, not of a table.
    if (cells.length > 1 && marker.test(cells[0].text.trim()) && (cells.length === 2 || !/\d|[a-z]/i.test(cells[0].text))) cells.splice(0, 2, { text: `${cells[0].text.trim()} ${cells[1].text.trim()}`, x: cells[0].x, end: cells[1].end })
    return { text: cells.map((c) => c.text.trim()).join(' '), x: row[0].x, y: row[0].y, size: Math.max(...row.map((b) => b.size)), bold: row.every((b) => b.bold), cells }
  })
}

export interface Paragraph {
  text: string
  size: number
  bold: boolean
}

/** Joins lines into paragraphs using the spacing between them. */
export function toParagraphs(lines: Line[]): Paragraph[] {
  const out: Paragraph[] = []
  let last: Line | null = null
  const rightEdge = lines.reduce((m, l) => Math.max(m, l.cells.at(-1)!.end), 0)
  for (const line of lines) {
    const near = last && Math.abs(line.size - last.size) < 1 && line.bold === last.bold && line.y - last.y < last.size * 1.55 && line.y > last.y
    const bullet = /^([•◦▪‣–-]|\d{1,3}[.)])\s/.test(line.text)
    const shortEnd = last && /[.!?:]$/.test(last.text) && last.cells.at(-1)!.end < rightEdge * 0.8
    if (near && !bullet && !shortEnd) {
      const p = out.at(-1)!
      p.text = /[a-z]-$/.test(p.text) ? p.text.slice(0, -1) + line.text : `${p.text} ${line.text}`
    } else out.push({ text: line.text, size: line.size, bold: line.bold })
    last = line
  }
  return out
}
