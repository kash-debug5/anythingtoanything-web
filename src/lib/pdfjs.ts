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

/** Marks the words of a text run that a link covers. Marks are private-use characters: start, link number, end. */
export function markLink(text: string, from: number, to: number, n: number) {
  let a = Math.max(0, Math.round(from * text.length))
  let b = Math.min(text.length, Math.round(to * text.length))
  // Link boxes are drawn loosely, so settle on whole words.
  while (a > 0 && a < text.length && /\S/.test(text[a]) && /\S/.test(text[a - 1])) a--
  while (b > 0 && b < text.length && /\S/.test(text[b]) && /\S/.test(text[b - 1])) b++
  while (/\s/.test(text[a] ?? '')) a++
  while (/\s/.test(text[b - 1] ?? '')) b--
  return b > a ? `${text.slice(0, a)}\ue000${n}\ue001${text.slice(a, b)}\ue002${text.slice(b)}` : text
}

/**
 * A page's text as lines, top to bottom. Cells split where there is a wide gap.
 * Pass `links` to collect web addresses; the words they cover are then marked in the text.
 */
export async function readLines(doc: Doc, index: number, links?: string[]): Promise<Line[]> {
  const page = await doc.getPage(index + 1)
  const view = page.getViewport({ scale: 1 })
  const { items } = await page.getTextContent()
  const bits = items.flatMap((i) => {
    if (!('str' in i) || !i.str.trim()) return []
    const m = pdfjs.Util.transform(view.transform, i.transform)
    const size = Math.hypot(m[2], m[3]) || i.height || 10
    return [{ text: i.str, x: m[4], y: m[5], w: i.width, size, bold: /bold|black|heavy/i.test(i.fontName + (page.commonObjs.has(i.fontName) ? page.commonObjs.get(i.fontName)?.name : '')) }]
  })
  if (links) {
    for (const a of await page.getAnnotations()) {
      if (a.subtype !== 'Link' || !a.url) continue
      const r = [...view.convertToViewportPoint(a.rect[0], a.rect[1]), ...view.convertToViewportPoint(a.rect[2], a.rect[3])]
      const [x0, x1, y0, y1] = [Math.min(r[0], r[2]), Math.max(r[0], r[2]), Math.min(r[1], r[3]), Math.max(r[1], r[3])]
      for (const bit of bits) {
        const middle = bit.y - bit.size * 0.3
        const cover = Math.min(x1, bit.x + bit.w) - Math.max(x0, bit.x)
        if (middle < y0 || middle > y1 || cover < bit.size * 0.4 || bit.text.includes('\ue000')) continue
        bit.text = markLink(bit.text, (x0 - bit.x) / bit.w, (x1 - bit.x) / bit.w, links.push(a.url) - 1)
      }
    }
  }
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
