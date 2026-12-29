import { endingOf } from '../../data/formats'
import { identify } from './identify'
import type { Options, Output, Progress } from '../../types'
import { stem } from '../format'
import type { Made } from './engines'
import { convertImage } from './magick'

/* Pictures: between types, onto pages, and as drawings. */

const quality: Record<string, [best: number, good: number, small: number]> = { jpg: [96, 85, 65], webp: [100, 88, 70], avif: [90, 72, 50], jxl: [100, 88, 70], jp2: [100, 60, 35] }
/** Types that already dropped detail when they were made. Keeping their pixels exactly would only make a larger file. */
const lossySource = /^(jpg|webp|heic|avif|jp2)$/

const levelOf = (from: string, to: string, o: Options) => {
  const [best, good, small] = quality[to] ?? [100, 100, 100]
  if (o.quality === 'good') return good
  if (o.quality === 'small') return small
  return best === 100 && lossySource.test(from) ? 96 : best
}
export const make = (data: Uint8Array<ArrayBuffer> | Blob) => new Blob([data as BlobPart])

/** Draws an SVG with the browser, at any size. */
export async function drawSvg(file: Blob, side: number): Promise<File> {
  let text: string
  const head = new Uint8Array(await file.slice(0, 2).arrayBuffer())
  if (head[0] === 0x1f && head[1] === 0x8b) text = await new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).text()
  else text = await file.text()
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml')
  const svg = doc.documentElement
  if (svg.localName !== 'svg') throw new Error('This is not a readable SVG drawing.')
  const box = (svg.getAttribute('viewBox') ?? '').split(/[\s,]+/).map(Number)
  const size = (k: string) => (/%$/.test(svg.getAttribute(k) ?? '%') ? 0 : parseFloat(svg.getAttribute(k)!)) || 0
  const [w, h] = [size('width') || box[2] || 300, size('height') || box[3] || 150]
  if (!svg.hasAttribute('viewBox')) svg.setAttribute('viewBox', `0 0 ${w} ${h}`)
  const k = (side || Math.max(w, h)) / Math.max(w, h)
  svg.setAttribute('width', String(Math.round(w * k)))
  svg.setAttribute('height', String(Math.round(h * k)))
  if (!svg.getAttribute('xmlns')) svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(doc)], { type: 'image/svg+xml' }))
  try {
    const img = new Image()
    img.src = url
    await img.decode().catch(() => {
      throw new Error('This SVG drawing could not be read.')
    })
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(w * k))
    canvas.height = Math.max(1, Math.round(h * k))
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
    return new File([await new Promise<Blob>((yes, no) => canvas.toBlob((b) => (b ? yes(b) : no(new Error('This drawing is too large.'))), 'image/png'))], 'drawing.png')
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Brings the few types that ImageMagick cannot open to PNG first. */
async function ready(file: File, from: string, side: number): Promise<{ file: Blob; from: string }> {
  if (from === 'svg') return { file: await drawSvg(file, side || 2560), from: 'png' }
  if (from === 'icns') {
    const { blob, type } = await (await import('./icns')).fromIcns(file)
    return { file: blob, from: type }
  }
  // Camera files are told apart by their endings.
  return { file, from: from === 'raw' ? endingOf(file.name) : from === 'ico' && endingOf(file.name) === 'cur' ? 'cur' : from }
}

export async function convertPicture(file: File, from: string, to: string, o: Options, progress: Progress): Promise<{ outputs: Output[]; note?: string }> {
  const name = stem(file.name)
  const side = Number(o.side) || 0
  if (to === 'svg') return { outputs: [{ name: `${name}.svg`, blob: await trace(file, from, Number(o.colors) || 24, progress) }], note: 'The picture was traced into shapes. This suits logos, icons and simple drawings. Photos come out looking painted.' }
  const source = await ready(file, from, side)
  const made = await convertImage(source.file, { from: source.from, to, quality: levelOf(from, to, o), side: from === 'svg' ? 0 : side, details: o.details !== false, back: String(o.back ?? '#ffffff'), every: Boolean(o.every) }, progress)
  const notes = [
    to === 'gif' && !/^(gif|apng)$/.test(from) && 'GIF holds 256 colours at most, so photos lose some shades. PNG keeps them all.',
    to === 'ico' && 'The icon holds every usual size, up to 256 pixels.',
    from === 'raw' && 'Developed with the camera\'s own white balance. A photo editor gives you more control over light and colour.',
  ].filter(Boolean)
  return { outputs: made.map((m) => ({ name: `${name}${m.name ? ` ${m.name}` : ''}.${to}`, blob: make(m.data) })), note: notes.join(' ') || undefined }
}

async function trace(file: File, from: string, colors: number, progress: Progress): Promise<Blob> {
  const side = 1600
  const source = await ready(file, from, side)
  const [png] = await convertImage(source.file, { from: source.from, to: 'png', quality: 100, side, details: false, back: '#ffffff', every: false }, (f, l) => progress(f * 0.5, l))
  progress(0.6, 'Tracing the shapes')
  const bitmap = await createImageBitmap(make(png.data))
  const canvas = document.createElement('canvas')
  ;[canvas.width, canvas.height] = [bitmap.width, bitmap.height]
  const c = canvas.getContext('2d')!
  c.drawImage(bitmap, 0, 0)
  const { default: tracer } = await import('imagetracerjs')
  await new Promise((r) => setTimeout(r))
  const svg: string = tracer.imagedataToSVG(c.getImageData(0, 0, canvas.width, canvas.height), { numberofcolors: colors, colorquantcycles: 4, ltres: 0.8, qtres: 0.8, pathomit: 6, strokewidth: 0.6, linefilter: true, roundcoords: 1, viewbox: true, desc: false })
  return new Blob([svg], { type: 'image/svg+xml' })
}

const seeThrough = async (png: Blob) => {
  const bitmap = await createImageBitmap(png)
  const k = Math.min(1, 400 / Math.max(bitmap.width, bitmap.height))
  const canvas = new OffscreenCanvas(Math.max(1, Math.round(bitmap.width * k)), Math.max(1, Math.round(bitmap.height * k)))
  const c = canvas.getContext('2d')!
  c.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  const { data } = c.getImageData(0, 0, canvas.width, canvas.height)
  for (let i = 3; i < data.length; i += 4) if (data[i] < 250) return true
  return false
}

/** Any picture as PNG or JPEG files, one for each page, for programs that know only those two. */
export async function asPictures(file: File, progress: Progress = () => {}): Promise<Uint8Array<ArrayBuffer>[]> {
  const head = new Uint8Array(await file.slice(0, 16).arrayBuffer())
  const from = (await identify(file)) ?? 'png'
  const every = from === 'tiff'
  // Photos stay photos: a PNG of one would be many times larger and look the same.
  const photo = /^(heic|raw|avif|jpg)$/.test(from) || (from === 'webp' && head[15] === 0x20)
  const source = await ready(file, from, 3000)
  const made = await convertImage(source.file, { from: source.from, to: photo ? 'jpg' : 'png', quality: 97, side: 0, details: false, back: '#ffffff', every }, progress)
  if (photo && from === 'avif' && (await seeThrough(file).catch(() => false))) return (await convertImage(file, { from, to: 'png', quality: 100, side: 0, details: false, back: '#ffffff', every: false }, progress)).map((m) => m.data)
  return made.map((m) => m.data)
}

/** A small copy to look at, for types that the browser cannot show. */
export async function thumbnailOf(file: File, from: string): Promise<Blob> {
  const source = await ready(file, from, 640)
  const [small] = await convertImage(source.file, { from: source.from, to: 'png', quality: 100, side: 640, details: false, back: '#ffffff', every: false }, () => {})
  return new Blob([small.data], { type: 'image/png' })
}

/** Page pictures into a type that only the image engine writes. TIFF holds them all in one file. */
export async function fromPages(pages: File[], name: string, to: string, o: Options, progress: Progress): Promise<Output[]> {
  if (to === 'tiff' && pages.length > 1) {
    const data = await convertImage(pages[0], { from: 'png', to: 'tiff', quality: 100, side: 0, details: false, back: '#ffffff', every: true, more: await Promise.all(pages.slice(1).map((p) => p.arrayBuffer())) }, progress)
    return [{ name: `${name}.tiff`, blob: make(data[0].data) }]
  }
  const out: Output[] = []
  for (const [i, page] of pages.entries()) out.push(...(await convertPicture(page, 'png', to, o, (f, l) => progress((i + f) / pages.length, l))).outputs)
  return out
}

/** True for a GIF, APNG or WebP with more than one frame. */
export async function isMoving(file: File): Promise<boolean> {
  const b = new Uint8Array(await file.arrayBuffer())
  if (b[0] === 0x52) return b[12] === 0x56 && b[15] === 0x58 && (b[20] & 2) !== 0
  if (b[0] === 0x89) {
    for (let i = 8; i + 8 < b.length; i += 12 + ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3])) if (String.fromCharCode(...b.subarray(i + 4, i + 8)) === 'acTL') return true
    return false
  }
  // Each GIF frame starts with a graphic control block.
  let frames = 0
  for (let i = 13; i + 8 < b.length && frames < 2; i++) if (b[i] === 0x21 && b[i + 1] === 0xf9 && b[i + 2] === 4 && b[i + 7] === 0 && (b[i + 8] === 0x2c || b[i + 8] === 0x21)) frames++
  return frames > 1
}

/** Letters found in a picture. */
export async function readPicture(file: File, from: string, progress: Progress): Promise<string> {
  const source = await ready(file, from, 2560)
  const [png] = await convertImage(source.file, { from: source.from, to: 'png', quality: 100, side: 3200, details: false, back: '#ffffff', every: false }, (f, l) => progress(f * 0.3, l))
  const { createWorker } = await import('tesseract.js')
  const base = new URL(`${import.meta.env.BASE_URL}vendor/tesseract/`, location.href).href
  const worker = await createWorker('eng', 1, { workerPath: `${base}worker.min.js`, corePath: base.slice(0, -1), langPath: base.slice(0, -1), logger: (m) => m.status === 'recognizing text' && progress(0.3 + m.progress * 0.7, 'Reading the letters') })
  try {
    const { data } = await worker.recognize(make(png.data) as Blob, {}, { text: true, blocks: true })
    // In a photo, leaves and bricks look like letters too. Only lines that the reader is fairly sure of count.
    const paragraphs = (data.blocks ?? []).flatMap((b) => b.paragraphs.map((p) => p.lines.filter((l) => l.confidence >= 50 && /[\p{L}\p{N}]{2}/u.test(l.text)).map((l) => l.text.trimEnd()).join('\n')))
    const text = paragraphs.filter(Boolean).join('\n\n')
    if (!text) throw new Error(`No readable text was found in “${file.name}”.`)
    return text
  } finally {
    await worker.terminate()
  }
}

/** A Word document or a slide show with one picture on each page. */
export async function onPages(file: File, to: 'docx' | 'pptx', progress: Progress): Promise<Blob> {
  const { heldAs } = await import('../engine/images')
  let pictures = [new Uint8Array(await file.arrayBuffer())]
  const [b] = pictures
  const fine = (b[0] === 0x89 && b[1] === 0x50) || (b[0] === 0xff && b[1] === 0xd8 && heldAs(b) === 1)
  if (!fine) {
    const from = (await identify(file)) ?? 'png'
    pictures = from === 'jpg' ? (await convertImage(file, { from, to: 'jpg', quality: 97, side: 0, details: false, back: '#ffffff', every: false }, progress)).map((m) => m.data) : await asPictures(file, progress)
  }
  const sized = await Promise.all(pictures.map(async (data) => {
    const { width, height } = await createImageBitmap(make(data))
    return { data, width, height, type: data[0] === 0xff ? ('jpg' as const) : ('png' as const) }
  }))
  if (to === 'docx') {
    const { Document, ImageRun, Packer, PageOrientation, Paragraph } = await import('docx')
    return Packer.toBlob(new Document({
      sections: sized.map(({ data, width, height, type }) => {
        const wide = width > height
        const [pw, ph] = wide ? [1123, 794] : [794, 1123]
        const k = Math.min(1, (pw - 100) / width, (ph - 110) / height)
        return {
          properties: { page: { size: { width: 11906, height: 16838, orientation: wide ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT }, margin: { top: 720, bottom: 720, left: 720, right: 720 } } },
          children: [new Paragraph({ alignment: 'center', children: [new ImageRun({ type, data, transformation: { width: Math.round(width * k), height: Math.round(height * k) } })] })],
        }
      }),
    }))
  }
  const { default: Pptx } = await import('pptxgenjs')
  const { dataUrl } = await import('../engine/faithful')
  const deck = new Pptx()
  deck.layout = 'LAYOUT_WIDE'
  for (const { data, width, height, type } of sized) {
    const k = Math.min(13.333 / width, 7.5 / height)
    const [w, h] = [width * k, height * k]
    deck.addSlide().addImage({ data: await dataUrl(new Blob([data], { type: type === 'jpg' ? 'image/jpeg' : 'image/png' })), x: (13.333 - w) / 2, y: (7.5 - h) / 2, w, h })
  }
  return (await deck.write({ outputType: 'blob' })) as Blob
}

export type { Made }
