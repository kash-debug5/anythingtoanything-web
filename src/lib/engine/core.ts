import { PDFDict, PDFDocument, PDFInvalidObject, PDFName, PDFRawStream, StandardFonts, degrees, rgb, type PDFFont, type PDFImage, type PDFPage } from '@cantoo/pdf-lib'
import type { Item, Output } from '../../types'
import { formatPages, parsePages } from '../ranges'

export const PDF = 'application/pdf'

export async function loadPdf(item: Pick<Item, 'file' | 'password' | 'name'>, options: { ignoreEncryption?: boolean } = {}) {
  const bytes = new Uint8Array(await item.file.arrayBuffer())
  const doc = await PDFDocument.load(bytes, { password: item.password ?? '', updateMetadata: false, ...options })
  if (!options.ignoreEncryption) dropOldLock(doc)
  return doc
}

/**
 * pdf-lib decrypts a file but keeps its old cross-reference tables and lock details as
 * loose objects. Saved again, those make some readers ask for a password that no longer fits.
 */
function dropOldLock({ context }: PDFDocument) {
  const stale = (type: unknown) => type === PDFName.of('XRef') || type === PDFName.of('ObjStm')
  for (const [ref, object] of context.enumerateIndirectObjects()) {
    let drop = false
    if (object instanceof PDFRawStream) drop = stale(object.dict.get(PDFName.of('Type')))
    else if (object instanceof PDFInvalidObject) {
      const bytes = new Uint8Array(object.sizeInBytes())
      object.copyBytesInto(bytes, 0)
      drop = /\/Type\s*\/XRef/.test(new TextDecoder('latin1').decode(bytes))
    } else if (object instanceof PDFDict) drop = object.get(PDFName.of('Filter')) === PDFName.of('Standard') && object.has(PDFName.of('O')) && object.has(PDFName.of('U'))
    if (drop) context.delete(ref)
  }
}

export async function savePdf(doc: PDFDocument, name: string): Promise<Output> {
  doc.setProducer('ATA')
  return { name, blob: new Blob([(await doc.save()) as BlobPart], { type: PDF }) }
}

/** Copies pages into a new document, so nothing outside the chosen pages is carried over. */
export async function pickPages(source: PDFDocument, indexes: number[]) {
  const out = await PDFDocument.create()
  for (const page of await out.copyPages(source, indexes)) out.addPage(page)
  return out
}

export const allPages = (doc: PDFDocument) => doc.getPageIndices()
export const pagesFrom = (text: unknown, doc: PDFDocument) => parsePages(String(text ?? ''), doc.getPageCount())
export const rangeName = (indexes: number[]) => (indexes.length === 1 ? `page ${indexes[0] + 1}` : `pages ${formatPages(indexes)}`)

export const turn = (page: PDFPage, by: number) => page.setRotation(degrees((((page.getRotation().angle + by) % 360) + 360) % 360))

export function hex(color: string) {
  const n = parseInt(color.slice(1), 16)
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255)
}

/**
 * The page as a reader sees it: rotation and crop applied, origin at the top left.
 * `at` turns a visual point into page coordinates; `angle` keeps drawings upright.
 */
export function view(page: PDFPage) {
  const box = page.getCropBox()
  const angle = ((page.getRotation().angle % 360) + 360) % 360
  const flat = angle % 180 === 0
  const w = flat ? box.width : box.height
  const h = flat ? box.height : box.width
  const at = (x: number, y: number): [number, number] => {
    if (angle === 90) return [box.x + y, box.y + x]
    if (angle === 180) return [box.x + box.width - x, box.y + y]
    if (angle === 270) return [box.x + box.width - y, box.y + box.height - x]
    return [box.x + x, box.y + box.height - y]
  }
  return { w, h, angle, at }
}

export interface TextStyle {
  size: number
  color?: string
  bold?: boolean
  italic?: boolean
  opacity?: number
}

/**
 * Draws text in any language. Built-in PDF fonts cover Western European letters;
 * anything else is drawn with the device's own fonts and placed as a sharp image.
 */
export class Writer {
  private images = new Map<string, Promise<PDFImage>>()
  private constructor(
    readonly doc: PDFDocument,
    private fonts: PDFFont[],
    private known: Set<number>,
  ) {}

  static async for(doc: PDFDocument) {
    const fonts = await Promise.all(
      [StandardFonts.Helvetica, StandardFonts.HelveticaBold, StandardFonts.HelveticaOblique, StandardFonts.HelveticaBoldOblique].map((f) => doc.embedFont(f)),
    )
    return new Writer(doc, fonts, new Set(fonts[0].getCharacterSet()))
  }

  private font = (s: TextStyle) => this.fonts[(s.bold ? 1 : 0) + (s.italic ? 2 : 0)]
  private plain = (text: string) => [...text].every((c) => this.known.has(c.codePointAt(0)!))
  private css = (s: TextStyle, px: number) => `${s.italic ? 'italic ' : ''}${s.bold ? '700' : '400'} ${px}px Helvetica, Arial, sans-serif`

  width(text: string, style: TextStyle) {
    if (this.plain(text)) return this.font(style).widthOfTextAtSize(text, style.size)
    const ctx = document.createElement('canvas').getContext('2d')!
    ctx.font = this.css(style, 100)
    return (ctx.measureText(text).width * style.size) / 100
  }

  /** Draws one line with its baseline at (x, y) in page coordinates. */
  async draw(page: PDFPage, text: string, x: number, y: number, style: TextStyle, angle = 0) {
    if (!text) return
    const { size, color = '#000000', opacity = 1 } = style
    if (this.plain(text)) {
      page.drawText(text, { x, y, size, font: this.font(style), color: hex(color), opacity, rotate: degrees(angle) })
      return
    }
    const px = 96
    const key = [text, color, style.bold, style.italic].join('|')
    let image = this.images.get(key)
    if (!image) {
      const canvas = document.createElement('canvas')
      const ctx = canvas.getContext('2d')!
      ctx.font = this.css(style, px)
      canvas.width = Math.ceil(ctx.measureText(text).width) + 4
      canvas.height = px * 1.5
      ctx.font = this.css(style, px)
      ctx.fillStyle = color
      ctx.fillText(text, 0, px * 1.1)
      image = this.doc.embedPng(canvas.toDataURL('image/png'))
      this.images.set(key, image)
    }
    const img = await image
    const k = size / px
    const drop = px * 0.4 * k
    const rad = (angle * Math.PI) / 180
    page.drawImage(img, { x: x + Math.sin(rad) * drop, y: y - Math.cos(rad) * drop, width: img.width * k, height: img.height * k, opacity, rotate: degrees(angle) })
  }
}

export async function embedDataUrl(doc: PDFDocument, src: string) {
  return src.startsWith('data:image/png') ? doc.embedPng(src) : doc.embedJpg(src)
}

/** Draws any browser-readable image to a canvas, optionally turned and shrunk. */
export async function toCanvas(source: Blob, turnBy = 0, maxSide = 6000) {
  const bitmap = await createImageBitmap(source).catch(() => {
    throw new Error('This image could not be read. Try saving it as JPG or PNG first.')
  })
  const k = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const w = Math.round(bitmap.width * k)
  const h = Math.round(bitmap.height * k)
  const flat = turnBy % 180 === 0
  const canvas = document.createElement('canvas')
  canvas.width = flat ? w : h
  canvas.height = flat ? h : w
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.translate(canvas.width / 2, canvas.height / 2)
  ctx.rotate((turnBy * Math.PI) / 180)
  ctx.drawImage(bitmap, -w / 2, -h / 2, w, h)
  bitmap.close()
  return canvas
}

/** Lets the browser paint between heavy steps. */
export const breathe = () => new Promise<void>((r) => setTimeout(r))
