import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFRawStream, TextRenderingMode, decodePDFRawStream, degrees } from '@cantoo/pdf-lib'
import type { Engine, Output } from '../../types'
import { count, stem } from '../format'
import { openBytes, renderPage, toBlob } from '../pdfjs'
import { Writer, breathe, loadPdf, savePdf, view } from './core'

const num = (dict: PDFDict, key: string) => {
  const v = dict.lookup(PDFName.of(key))
  return v instanceof PDFNumber ? v.asNumber() : 0
}

/** 1 for grey, 3 for RGB, 0 for anything we should leave alone (CMYK, indexed, spot colours). */
function channels(dict: PDFDict): 0 | 1 | 3 {
  const cs = dict.lookup(PDFName.of('ColorSpace'))
  if (cs === PDFName.of('DeviceRGB')) return 3
  if (cs === PDFName.of('DeviceGray')) return 1
  if (cs instanceof PDFArray && cs.lookup(0) === PDFName.of('ICCBased')) {
    const profile = cs.lookup(1)
    const n = profile instanceof PDFRawStream ? num(profile.dict, 'N') : 0
    return n === 3 || n === 1 ? n : 0
  }
  return 0
}

/** Drops EXIF blocks: a PDF ignores their rotation, but a browser would apply it. */
function withoutExif(jpg: Uint8Array) {
  const parts = [jpg.subarray(0, 2)]
  let i = 2
  while (i + 4 < jpg.length && jpg[i] === 0xff && jpg[i + 1] !== 0xda) {
    const size = 2 + (jpg[i + 2] << 8) + jpg[i + 3]
    if (jpg[i + 1] !== 0xe1) parts.push(jpg.subarray(i, i + size))
    i += size
  }
  parts.push(jpg.subarray(i))
  return new Blob(parts as BlobPart[], { type: 'image/jpeg' })
}

async function shrinkImage(stream: PDFRawStream, maxSide: number, quality: number) {
  const { dict } = stream
  const w = num(dict, 'Width')
  const h = num(dict, 'Height')
  const n = channels(dict)
  if (!n || w * h < 6400 || dict.has(PDFName.of('Decode')) || dict.has(PDFName.of('ImageMask'))) return null
  let filter = dict.lookup(PDFName.of('Filter'))
  if (filter instanceof PDFArray) filter = filter.size() === 1 ? filter.lookup(0) : undefined

  let source: ImageBitmap
  if (filter === PDFName.of('DCTDecode')) {
    source = await createImageBitmap(withoutExif(stream.contents))
  } else if (filter === PDFName.of('FlateDecode') && num(dict, 'BitsPerComponent') === 8 && !dict.has(PDFName.of('DecodeParms'))) {
    const raw = decodePDFRawStream(stream).decode()
    if (raw.length < w * h * n) return null
    const px = new ImageData(w, h)
    for (let i = 0, j = 0; i < px.data.length; i += 4, j += n) {
      px.data[i] = raw[j]
      px.data[i + 1] = raw[j + (n === 3 ? 1 : 0)]
      px.data[i + 2] = raw[j + (n === 3 ? 2 : 0)]
      px.data[i + 3] = 255
    }
    source = await createImageBitmap(px)
  } else return null
  if (source.width !== w || source.height !== h) return null

  const k = Math.min(1, maxSide / Math.max(w, h))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(w * k))
  canvas.height = Math.max(1, Math.round(h * k))
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
  source.close()
  const bytes = new Uint8Array(await (await toBlob(canvas, 'image/jpeg', quality)).arrayBuffer())
  if (bytes.length > stream.contents.length * 0.92) return null

  const next = dict.clone()
  next.set(PDFName.of('Width'), PDFNumber.of(canvas.width))
  next.set(PDFName.of('Height'), PDFNumber.of(canvas.height))
  next.set(PDFName.of('BitsPerComponent'), PDFNumber.of(8))
  next.set(PDFName.of('ColorSpace'), PDFName.of('DeviceRGB'))
  next.set(PDFName.of('Filter'), PDFName.of('DCTDecode'))
  next.set(PDFName.of('Length'), PDFNumber.of(bytes.length))
  next.delete(PDFName.of('DecodeParms'))
  return PDFRawStream.of(next, bytes)
}

export const compress: Engine = async ({ items, options }, progress) => {
  const level = String(options.level)
  const [maxSide, quality] = level === 'strong' ? [1100, 0.5] : [1800, 0.72]
  const outputs: Output[] = []
  let before = 0
  let kept = 0
  for (const [i, item] of items.entries()) {
    before += item.file.size
    const doc = await loadPdf(item)
    if (level !== 'light') {
      const images = doc.context.enumerateIndirectObjects().filter(([, o]) => o instanceof PDFRawStream && o.dict.lookup(PDFName.of('Subtype')) === PDFName.of('Image'))
      for (const [j, [ref, stream]] of images.entries()) {
        progress((i + j / images.length) / items.length, item.name)
        try {
          const smaller = await shrinkImage(stream as PDFRawStream, maxSide, quality)
          if (smaller) doc.context.assign(ref, smaller)
        } catch {
          // An image the browser cannot decode stays as it is.
        }
        await breathe()
      }
    }
    // Copying only what the pages use leaves unused objects behind.
    const hasForm = doc.catalog.has(PDFName.of('AcroForm'))
    let packed = doc
    if (!hasForm && !doc.catalog.has(PDFName.of('Outlines'))) {
      packed = await PDFDocument.create()
      for (const page of await packed.copyPages(doc, doc.getPageIndices())) packed.addPage(page)
    }
    const out = await savePdf(packed, `${stem(item.name)}-compressed.pdf`)
    if (out.blob.size >= item.file.size) {
      kept++
      outputs.push({ name: out.name, blob: item.file })
    } else outputs.push(out)
  }
  const note = kept === items.length
    ? 'Already as small as this level can make it, so the original was kept.'
    : kept ? `${count(kept, 'file')} could not be made smaller and ${kept === 1 ? 'was' : 'were'} left as is.` : undefined
  return { outputs, before, note }
}

export const repair: Engine = async ({ items }, progress) => {
  const outputs: Output[] = []
  const notes: string[] = []
  for (const [i, item] of items.entries()) {
    progress(i / items.length, item.name)
    const name = `${stem(item.name)}-repaired.pdf`
    try {
      const doc = await loadPdf(item)
      const total = doc.getPageCount()
      if (!total) throw new Error('empty')
      const out = await PDFDocument.create()
      for (const page of await out.copyPages(doc, doc.getPageIndices())) out.addPage(page)
      const result = await savePdf(out, name)
      const check = await openBytes(new Uint8Array(await result.blob.arrayBuffer()))
      for (let p = 1; p <= check.numPages; p++) await (await check.getPage(p)).getOperatorList()
      await check.loadingTask.destroy()
      outputs.push(result)
      notes.push(`“${item.name}”: structure rebuilt, ${count(total, 'page')} kept.`)
      continue
    } catch {
      // The structure is beyond rebuilding. Recover what can still be drawn.
    }
    const source = await openBytes(new Uint8Array(await item.file.arrayBuffer()), item.password).catch(() => null)
    const out = await PDFDocument.create()
    for (let p = 0; source && p < source.numPages; p++) {
      progress((i + p / source.numPages) / items.length, item.name)
      try {
        const { width, height } = (await source.getPage(p + 1)).getViewport({ scale: 1 })
        const image = await out.embedJpg(await (await toBlob(await renderPage(source, p, 2), 'image/jpeg', 0.9)).arrayBuffer())
        out.addPage([width, height]).drawImage(image, { width, height })
      } catch {
        // This page cannot be read.
      }
    }
    if (!out.getPageCount()) throw new Error(`Nothing readable is left in “${item.name}”. Look for an earlier copy or ask the sender for a new one.`)
    outputs.push(await savePdf(out, name))
    notes.push(`“${item.name}”: ${out.getPageCount()} of ${count(source!.numPages, 'page')} recovered as images.`)
  }
  return { outputs, note: notes.join(' ') }
}

export const toPdfA: Engine = async ({ items, options }, progress) => {
  const outputs: Output[] = []
  for (const [i, item] of items.entries()) {
    progress(i / items.length, item.name)
    const doc = await loadPdf(item)
    doc.convertToPDFA({ conformance: options.conformance as '1B' | '2B' | '3B' })
    // PDF/A-1 predates compressed object streams.
    const bytes = await doc.save({ useObjectStreams: options.conformance !== '1B' })
    outputs.push({ name: `${stem(item.name)}-pdfa.pdf`, blob: new Blob([bytes as BlobPart], { type: 'application/pdf' }) })
  }
  return { outputs, note: 'Archive metadata and colour profile added. If you must prove conformance, check the file with a validator such as veraPDF.' }
}

export const ocr: Engine = async ({ items }, progress) => {
  const { createWorker } = await import('tesseract.js')
  const base = new URL(`${import.meta.env.BASE_URL}vendor/tesseract/`, location.href).href
  let tick = (_: number) => {}
  progress(0, 'Loading recognition data')
  const worker = await createWorker('eng', 1, {
    workerPath: `${base}worker.min.js`,
    corePath: base.slice(0, -1),
    langPath: base.slice(0, -1),
    logger: (m) => m.status === 'recognizing text' && tick(m.progress),
  })
  const outputs: Output[] = []
  let words = 0
  let skipped = 0
  try {
    for (const item of items) {
      const doc = await loadPdf(item)
      const source = await openBytes(new Uint8Array(await item.file.arrayBuffer()), item.password)
      const writer = await Writer.for(doc)
      const font = await doc.embedFont('Helvetica')
      const known = new Set(font.getCharacterSet())
      for (let p = 0; p < source.numPages; p++) {
        const label = `Page ${p + 1} of ${source.numPages}`
        tick = (f) => progress((p + f) / source.numPages, label)
        tick(0)
        const text = await (await source.getPage(p + 1)).getTextContent()
        if (text.items.some((t) => 'str' in t && t.str.trim())) {
          skipped++
          continue
        }
        const canvas = await renderPage(source, p, 200 / 72)
        const { data } = await worker.recognize(canvas, {}, { blocks: true, text: false })
        const page = doc.getPage(p)
        const v = view(page)
        const k = v.w / canvas.width
        for (const line of data.blocks?.flatMap((b) => b.paragraphs.flatMap((g) => g.lines)) ?? []) {
          for (const word of line.words) {
            const clean = [...word.text].filter((c) => known.has(c.codePointAt(0)!)).join('')
            if (!clean || word.confidence < 30) continue
            words++
            const size = ((word.bbox.x1 - word.bbox.x0) * k) / Math.max(0.01, writer.width(clean, { size: 1 }))
            const [x, y] = v.at(word.bbox.x0 * k, (line.baseline?.y0 ?? word.bbox.y1) * k)
            page.drawText(`${clean} `, { x, y, size, font, rotate: degrees(v.angle), renderMode: TextRenderingMode.Invisible })
          }
        }
      }
      await source.loadingTask.destroy()
      outputs.push(await savePdf(doc, `${stem(item.name)}-searchable.pdf`))
    }
  } finally {
    await worker.terminate()
  }
  const parts = [words ? `${count(words, 'word')} recognized.` : skipped ? '' : 'No readable text was found.', skipped ? `${count(skipped, 'page')} already had text and ${skipped === 1 ? 'was' : 'were'} left alone.` : '']
  return { outputs, note: parts.filter(Boolean).join(' ') }
}
