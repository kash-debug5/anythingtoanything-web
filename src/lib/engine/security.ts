import { PDFDocument } from '@cantoo/pdf-lib'
import type { Engine, Output } from '../../types'
import { count, stem } from '../format'
import { openBytes, renderPage, toBlob } from '../pdfjs'
import { loadPdf, savePdf } from './core'

export const protect: Engine = async ({ items, options }, progress) => {
  const outputs: Output[] = []
  for (const [i, item] of items.entries()) {
    progress(i / items.length, item.name)
    const doc = await loadPdf(item)
    const free = Boolean(options.printing) && Boolean(options.copying)
    doc.encrypt({
      userPassword: String(options.password),
      // A separate owner password is what makes the limits below count.
      ownerPassword: free ? String(options.password) : crypto.randomUUID(),
      permissions: {
        printing: options.printing ? 'highResolution' : false,
        copying: Boolean(options.copying),
        modifying: free,
        annotating: free,
        fillingForms: true,
        contentAccessibility: true,
        documentAssembly: free,
      },
    })
    outputs.push(await savePdf(doc, `${stem(item.name)}-protected.pdf`))
  }
  return { outputs, note: 'Encrypted with AES-256. Anyone opening it needs the password you chose.' }
}

export const unlock: Engine = async ({ items }, progress) => {
  const outputs: Output[] = []
  let already = 0
  for (const [i, item] of items.entries()) {
    progress(i / items.length, item.name)
    if (!item.password) already++
    const doc = await loadPdf(item)
    outputs.push(await savePdf(doc, `${stem(item.name)}-unlocked.pdf`))
  }
  return { outputs, note: already ? `${count(already, 'file')} opened without a password already.` : undefined }
}

export const redact: Engine = async ({ items: [item], marks }, progress) => {
  const doc = await loadPdf(item)
  const source = await openBytes(new Uint8Array(await item.file.arrayBuffer()), item.password)
  const marked = new Set(marks.map((m) => m.page))
  const out = await PDFDocument.create()
  for (let p = 0; p < source.numPages; p++) {
    progress(p / source.numPages, `Page ${p + 1} of ${source.numPages}`)
    if (!marked.has(p)) {
      const [page] = await out.copyPages(doc, [p])
      out.addPage(page)
      continue
    }
    const canvas = await renderPage(source, p, 200 / 72)
    const ctx = canvas.getContext('2d')!
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = '#000'
    for (const m of marks.filter((k) => k.page === p)) ctx.fillRect(m.x * canvas.width, m.y * canvas.height, m.w * canvas.width, m.h * canvas.height)
    const { width, height } = (await source.getPage(p + 1)).getViewport({ scale: 1 })
    const image = await out.embedJpg(await (await toBlob(canvas, 'image/jpeg', 0.92)).arrayBuffer())
    out.addPage([width, height]).drawImage(image, { width, height })
  }
  await source.loadingTask.destroy()
  return {
    outputs: [await savePdf(out, `${stem(item.name)}-redacted.pdf`)],
    note: `${count(marks.length, 'area')} removed for good on ${count(marked.size, 'page')}. Those pages are now images. Check the other pages for the same details before you share the file.`,
  }
}
