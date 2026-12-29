import { PDFDocument, degrees, type PDFImage, type PDFPage } from '@cantoo/pdf-lib'
import type { Engine, Options, Output, Progress } from '../../types'
import { stem } from '../format'
import { openBytes, renderPage, toBlob } from '../pdfjs'
import { breathe, savePdf, toCanvas } from './core'
import { keepColours } from './icc'

export const paper: Record<string, [number, number]> = { a4: [595.28, 841.89], letter: [612, 792], legal: [612, 1008] }

/** Makes a photo of paper look like paper: even lighting, white ground, dark ink. */
function clean(canvas: HTMLCanvasElement, mode: string) {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const { width: w, height: h } = canvas
  const img = ctx.getImageData(0, 0, w, h)
  const d = img.data
  const grey = new Float32Array(w * h)
  for (let i = 0; i < grey.length; i++) grey[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]
  if (mode === 'document') {
    // Estimate the paper's brightness in tiles, then divide the shadow out.
    const tile = Math.max(16, Math.round(Math.max(w, h) / 40))
    const tw = Math.ceil(w / tile)
    const th = Math.ceil(h / tile)
    const light = new Float32Array(tw * th)
    for (let ty = 0; ty < th; ty++)
      for (let tx = 0; tx < tw; tx++) {
        const seen: number[] = []
        for (let y = ty * tile; y < Math.min(h, (ty + 1) * tile); y += 3) for (let x = tx * tile; x < Math.min(w, (tx + 1) * tile); x += 3) seen.push(grey[y * w + x])
        seen.sort((a, b) => a - b)
        light[ty * tw + tx] = seen[Math.floor(seen.length * 0.85)] || 1
      }
    const at = (x: number, y: number) => light[Math.min(th - 1, Math.max(0, y)) * tw + Math.min(tw - 1, Math.max(0, x))]
    for (let y = 0; y < h; y++) {
      const fy = y / tile - 0.5
      const y0 = Math.floor(fy)
      for (let x = 0; x < w; x++) {
        const fx = x / tile - 0.5
        const x0 = Math.floor(fx)
        const a = fx - x0
        const b = fy - y0
        const l = (at(x0, y0) * (1 - a) + at(x0 + 1, y0) * a) * (1 - b) + (at(x0, y0 + 1) * (1 - a) + at(x0 + 1, y0 + 1) * a) * b
        const v = grey[y * w + x] / Math.max(40, l)
        grey[y * w + x] = Math.max(0, Math.min(1, (v - 0.45) / 0.43)) * 255
      }
    }
  }
  for (let i = 0; i < grey.length; i++) d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = grey[i]
  ctx.putImageData(img, 0, 0)
}

/** How a camera was held, from a JPEG's EXIF data: 1 is upright, 3, 6 and 8 are turned, the others are mirrored. */
export function heldAs(b: Uint8Array): number {
  for (let i = 2; i + 4 < b.length && b[i] === 0xff && b[i + 1] !== 0xda; i += 2 + (b[i + 2] << 8) + b[i + 3]) {
    if (b[i + 1] !== 0xe1 || b[i + 4] !== 0x45 || b[i + 5] !== 0x78) continue
    const t = i + 10
    const little = b[t] === 0x49
    const n16 = (x: number) => (little ? b[x] | (b[x + 1] << 8) : (b[x] << 8) | b[x + 1])
    const dir = t + (little ? n16(t + 4) | (n16(t + 6) << 16) : (n16(t + 4) << 16) | n16(t + 6))
    for (let k = 0; k < n16(dir); k++) if (n16(dir + 2 + k * 12) === 0x0112) return n16(dir + 2 + k * 12 + 8) || 1
  }
  return 1
}

const isJpg = (b: Uint8Array) => b[0] === 0xff && b[1] === 0xd8
const isPng = (b: Uint8Array) => b[0] === 0x89 && b[1] === 0x50

/** One picture as JPEG or PNG files that a PDF can hold. Those two go in untouched. Others lose nothing, or nothing the eye can see. */
async function forPdf(file: File, progress: Progress): Promise<Uint8Array<ArrayBuffer>[]> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (isPng(bytes) || (isJpg(bytes) && /^[1368]$/.test(String(heldAs(bytes))))) return [bytes]
  const { asPictures } = await import('../convert/pictures')
  return asPictures(file, progress)
}

const upright: Record<number, number> = { 3: 180, 6: 90, 8: 270 }

async function placeImage(doc: PDFDocument, bytes: Uint8Array<ArrayBuffer>, turnBy: number, o: Options) {
  const filter = String(o.filter ?? 'photo')
  let angle = (((turnBy + (isJpg(bytes) ? (upright[heldAs(bytes)] ?? 0) : 0)) % 360) + 360) % 360
  let image: PDFImage | null = null
  if (filter === 'photo') image = await (isJpg(bytes) ? doc.embedJpg(bytes) : doc.embedPng(bytes)).catch(() => null)
  if (image) await keepColours(doc, image, bytes)
  if (!image) {
    const canvas = await toCanvas(new Blob([bytes]), turnBy, filter === 'photo' ? 8000 : 2600)
    if (filter !== 'photo') clean(canvas, filter)
    const alpha = isPng(bytes) && filter === 'photo'
    const data = await (await toBlob(canvas, alpha ? 'image/png' : 'image/jpeg', 0.95)).arrayBuffer()
    image = alpha ? await doc.embedPng(data) : await doc.embedJpg(data)
    angle = 0
  }
  const side = angle % 180 !== 0
  const [iw, ih] = side ? [image.height, image.width] : [image.width, image.height]
  const margin = Number(o.margin ?? 0)
  let page: PDFPage
  let [x, y, w, h] = [margin, margin, iw, ih]
  if (!o.size || o.size === 'fit') {
    // Small pictures keep their size on screen. Large photos get a page no bigger than A4, with every pixel still there.
    const k = Math.min(0.75, 842 / Math.max(iw, ih))
    ;[w, h] = [iw * k, ih * k]
    page = doc.addPage([w + margin * 2, h + margin * 2])
  } else {
    let [pw, ph] = paper[String(o.size)]
    if (o.orientation === 'landscape' || (o.orientation !== 'portrait' && iw > ih)) [pw, ph] = [ph, pw]
    const k = Math.min((pw - margin * 2) / iw, (ph - margin * 2) / ih)
    ;[w, h] = [iw * k, ih * k]
    ;[x, y] = [(pw - w) / 2, (ph - h) / 2]
    page = doc.addPage([pw, ph])
  }
  // Turning the drawing, not the picture, keeps its data as it was.
  const at = angle === 90 ? { x, y: y + h } : angle === 180 ? { x: x + w, y: y + h } : angle === 270 ? { x: x + w, y } : { x, y }
  page.drawImage(image, { ...at, width: side ? h : w, height: side ? w : h, rotate: degrees(-angle) })
}

export const imagesToPdf: Engine = async ({ items, options }, progress) => {
  const outputs: Output[] = []
  let doc = await PDFDocument.create()
  for (const [i, item] of items.entries()) {
    progress(i / items.length, item.name)
    for (const picture of await forPdf(item.file, progress)) await placeImage(doc, picture, item.rotation, options)
    if (!options.combine) {
      outputs.push(await savePdf(doc, `${stem(item.name)}.pdf`))
      doc = await PDFDocument.create()
    }
    await breathe()
  }
  if (options.combine) outputs.push(await savePdf(doc, items.length === 1 ? `${stem(items[0].name)}.pdf` : `${stem(items[0].name)} and ${items.length - 1} more.pdf`))
  return { outputs }
}

/** Formats a canvas can write itself. Others are made from its PNG by the image engine. */
const canvasTypes: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png' }

/** Draws every page of a PDF as a picture. */
export async function drawPages(data: Uint8Array, password: string | undefined, name: string, to: string, options: Options, progress: Progress): Promise<Output[]> {
  const doc = await openBytes(data, password)
  const digits = String(doc.numPages).length
  const outputs: Output[] = []
  const pages: File[] = []
  for (let p = 0; p < doc.numPages; p++) {
    progress((p / doc.numPages) * (canvasTypes[to] ? 1 : 0.6), `Page ${p + 1} of ${doc.numPages}`)
    const canvas = await renderPage(doc, p, Number(options.dpi ?? 300) / 72, true, largest())
    const title = doc.numPages === 1 ? name : `${name} ${String(p + 1).padStart(digits, '0')}`
    const type = canvasTypes[to]
    // Text has sharp edges, which JPEG blurs unless it keeps nearly everything.
    const blob = await toBlob(canvas, type ?? 'image/png', 0.95)
    canvas.width = 0
    if (type) outputs.push({ name: `${title}.${to}`, blob })
    else pages.push(new File([blob], `${title}.png`))
  }
  await doc.loadingTask.destroy()
  if (pages.length) {
    const { fromPages } = await import('../convert/pictures')
    outputs.push(...(await fromPages(pages, name, to, options, (f, l) => progress(0.6 + f * 0.4, l))))
  }
  return outputs
}
/** Phones refuse canvases past about 16 megapixels. Computers take far larger ones. */
const largest = () => (/iPhone|iPad|Android|Mobile/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent)) ? 16_000_000 : 100_000_000)

export const pdfToImages: Engine = async ({ items, options }, progress) => {
  const format = String(options.format)
  const outputs: Output[] = []
  for (const [i, item] of items.entries()) outputs.push(...(await drawPages(new Uint8Array(await item.file.arrayBuffer()), item.password, stem(item.name), format === 'jpeg' ? 'jpg' : format, options, (f, l) => progress((i + f) / items.length, l))))
  return { outputs }
}
