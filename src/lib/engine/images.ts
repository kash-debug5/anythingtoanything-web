import { PDFDocument } from '@cantoo/pdf-lib'
import type { Engine, Item, Options, Output } from '../../types'
import { stem } from '../format'
import { openBytes, renderPage, toBlob } from '../pdfjs'
import { breathe, savePdf, toCanvas } from './core'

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

/** True when a JPEG carries an EXIF rotation that a PDF reader would ignore. */
function turnedJpeg(b: Uint8Array) {
  for (let i = 2; i + 4 < b.length && b[i] === 0xff && b[i + 1] !== 0xda; i += 2 + (b[i + 2] << 8) + b[i + 3]) if (b[i + 1] === 0xe1) return true
  return false
}

async function placeImage(doc: PDFDocument, item: Item, o: Options) {
  const bytes = new Uint8Array(await item.file.arrayBuffer())
  const isJpg = bytes[0] === 0xff && bytes[1] === 0xd8
  const isPng = bytes[0] === 0x89 && bytes[1] === 0x50
  const filter = String(o.filter ?? 'photo')
  let image
  if (item.rotation % 360 === 0 && filter === 'photo' && ((isJpg && !turnedJpeg(bytes)) || isPng)) {
    image = await (isJpg ? doc.embedJpg(bytes) : doc.embedPng(bytes)).catch(() => null)
  }
  if (!image) {
    const canvas = await toCanvas(item.file, item.rotation, filter === 'photo' ? 6000 : 2600)
    if (filter !== 'photo') clean(canvas, filter)
    const keepAlpha = isPng && filter === 'photo'
    const data = await (await toBlob(canvas, keepAlpha ? 'image/png' : 'image/jpeg', 0.9)).arrayBuffer()
    image = keepAlpha ? await doc.embedPng(data) : await doc.embedJpg(data)
  }
  const margin = Number(o.margin ?? 0)
  let [w, h] = [image.width * 0.75, image.height * 0.75]
  if (o.size === 'fit') {
    doc.addPage([w + margin * 2, h + margin * 2]).drawImage(image, { x: margin, y: margin, width: w, height: h })
    return
  }
  let [pw, ph] = paper[String(o.size)]
  if (o.orientation === 'landscape' || (o.orientation !== 'portrait' && w > h)) [pw, ph] = [ph, pw]
  const k = Math.min((pw - margin * 2) / w, (ph - margin * 2) / h)
  w *= k
  h *= k
  doc.addPage([pw, ph]).drawImage(image, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h })
}

export const imagesToPdf: Engine = async ({ items, options }, progress) => {
  const outputs: Output[] = []
  let doc = await PDFDocument.create()
  for (const [i, item] of items.entries()) {
    progress(i / items.length, item.name)
    await placeImage(doc, item, options)
    if (!options.combine) {
      outputs.push(await savePdf(doc, `${stem(item.name)}.pdf`))
      doc = await PDFDocument.create()
    }
    await breathe()
  }
  if (options.combine) outputs.push(await savePdf(doc, items.length === 1 ? `${stem(items[0].name)}.pdf` : `${stem(items[0].name)} and ${items.length - 1} more.pdf`))
  return { outputs }
}

export const pdfToImages: Engine = async ({ items, options }, progress) => {
  const format = String(options.format)
  const ext = format === 'jpeg' ? 'jpg' : format
  const outputs: Output[] = []
  for (const [i, item] of items.entries()) {
    const doc = await openBytes(new Uint8Array(await item.file.arrayBuffer()), item.password)
    const digits = String(doc.numPages).length
    for (let p = 0; p < doc.numPages; p++) {
      progress((i + p / doc.numPages) / items.length, `Page ${p + 1} of ${doc.numPages}`)
      const canvas = await renderPage(doc, p, Number(options.dpi) / 72)
      const name = doc.numPages === 1 ? stem(item.name) : `${stem(item.name)} ${String(p + 1).padStart(digits, '0')}`
      outputs.push({ name: `${name}.${ext}`, blob: await toBlob(canvas, `image/${format}`, 0.92) })
    }
    await doc.loadingTask.destroy()
  }
  return { outputs }
}
