import { BlendMode, LineCapStyle, PDFCheckBox, PDFDropdown, PDFOptionList, PDFRadioGroup, PDFTextField, degrees } from '@cantoo/pdf-lib'
import type { Engine, Output } from '../../types'
import { stem } from '../format'
import { Writer, breathe, embedDataUrl, hex, loadPdf, savePdf, view } from './core'

export function pageLabel(format: string, n: number, last: number) {
  if (format === 'page') return `Page ${n}`
  if (format === 'of') return `${n} of ${last}`
  if (format === 'pageof') return `Page ${n} of ${last}`
  return `${n}`
}

export const pageNumbers: Engine = async ({ items, options }, progress) => {
  const outputs: Output[] = []
  const [row, col] = String(options.position).split('-')
  const style = { size: Number(options.size), color: String(options.color) }
  for (const [i, item] of items.entries()) {
    const doc = await loadPdf(item)
    const pages = doc.getPages()
    const first = Math.max(1, Number(options.first))
    if (first > pages.length) throw new Error(`“${item.name}” has ${pages.length} pages, so numbering cannot start on page ${first}.`)
    const writer = await Writer.for(doc)
    const last = Number(options.start) + pages.length - first
    for (let p = first - 1; p < pages.length; p++) {
      if (p % 25 === 0) {
        progress((i + p / pages.length) / items.length, item.name)
        await breathe()
      }
      const v = view(pages[p])
      const text = pageLabel(String(options.format), Number(options.start) + p - first + 1, last)
      const w = writer.width(text, style)
      const pad = 28
      const x = col === 'left' ? pad : col === 'right' ? v.w - pad - w : (v.w - w) / 2
      const y = row === 'top' ? pad + style.size * 0.72 : v.h - pad
      await writer.draw(pages[p], text, ...v.at(x, y), style, v.angle)
    }
    outputs.push(await savePdf(doc, `${stem(item.name)}-numbered.pdf`))
  }
  return { outputs }
}

/** Where the middle of a w by h box goes, for a named position. Shared with the preview. */
export function place(position: string, W: number, H: number, w: number, h: number, pad: number): [number, number] {
  const [row, col] = position.split('-')
  const x = col === 'left' ? pad + w / 2 : col === 'right' ? W - pad - w / 2 : W / 2
  const y = row === 'top' ? pad + h / 2 : row === 'bottom' ? H - pad - h / 2 : H / 2
  return [x, y]
}

export const watermark: Engine = async ({ items, options: o }, progress) => {
  const outputs: Output[] = []
  const opacity = Number(o.opacity) / 100
  const scale = Number(o.scale) / 100
  const tilt = Number(o.angle)
  const rad = (tilt * Math.PI) / 180
  for (const [i, item] of items.entries()) {
    const doc = await loadPdf(item)
    const pages = doc.getPages()
    const writer = await Writer.for(doc)
    const image = o.kind === 'image' ? await embedDataUrl(doc, String(o.image)) : null
    const text = String(o.text ?? '').trim()
    for (const [p, page] of pages.entries()) {
      if (p % 25 === 0) {
        progress((i + p / pages.length) / items.length, item.name)
        await breathe()
      }
      const v = view(page)
      const targetW = v.w * scale * (o.tile ? 0.5 : 1)
      const size = image ? 0 : Math.min(targetW / writer.width(text, { size: 1, bold: true }), v.h * scale * 0.5)
      const w = image ? targetW : writer.width(text, { size, bold: true })
      const h = image ? (targetW * image.height) / image.width : size * 0.72
      const stamp = async (cx: number, cy: number) => {
        // Step from the centre to the bottom-left corner, along the tilted axes.
        const dx = -w / 2
        const dy = h / 2
        const x = cx + dx * Math.cos(rad) + dy * Math.sin(rad)
        const y = cy - dx * Math.sin(rad) + dy * Math.cos(rad)
        const [px, py] = v.at(x, y)
        if (image) page.drawImage(image, { x: px, y: py, width: w, height: h, opacity, rotate: degrees(v.angle + tilt) })
        else await writer.draw(page, text, px, py, { size, bold: true, color: String(o.color), opacity }, v.angle + tilt)
      }
      const bw = Math.abs(w * Math.cos(rad)) + Math.abs(h * Math.sin(rad))
      const bh = Math.abs(w * Math.sin(rad)) + Math.abs(h * Math.cos(rad))
      if (o.tile) {
        const stepX = Math.max(bw * 1.25, 40)
        const stepY = Math.max(bh * 1.25, 40)
        for (let y = stepY / 2, r = 0; y < v.h + stepY / 2; y += stepY, r++) for (let x = r % 2 ? 0 : stepX / 2; x < v.w + stepX / 2; x += stepX) await stamp(x, y)
      } else await stamp(...place(String(o.position), v.w, v.h, bw, bh, 28))
    }
    outputs.push(await savePdf(doc, `${stem(item.name)}-watermarked.pdf`))
  }
  return { outputs }
}

export const crop: Engine = async ({ items: [item], options, crop: c, cropPage }) => {
  const doc = await loadPdf(item)
  for (const [i, page] of doc.getPages().entries()) {
    if (options.scope === 'page' && i !== cropPage) continue
    const v = view(page)
    const [x1, y1] = v.at(c.x * v.w, c.y * v.h)
    const [x2, y2] = v.at((c.x + c.w) * v.w, (c.y + c.h) * v.h)
    page.setCropBox(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1))
  }
  return { outputs: [await savePdf(doc, `${stem(item.name)}-cropped.pdf`)] }
}

/** Places everything from the Edit and Sign screens. */
export const placeMarks =
  (suffix: string): Engine =>
  async ({ items: [item], marks }, progress) => {
    const doc = await loadPdf(item)
    const writer = await Writer.for(doc)
    for (const [i, m] of marks.entries()) {
      progress(i / marks.length)
      const page = doc.getPage(m.page)
      const v = view(page)
      const x = m.x * v.w
      const y = m.y * v.h
      const w = m.w * v.w
      const h = m.h * v.h
      const [px, py] = v.at(x, y + h)
      const color = m.color ?? '#15173a'
      if (m.kind === 'text') {
        const size = m.size ?? 14
        for (const [n, line] of (m.text ?? '').split('\n').entries()) {
          // 1.2 line height, with the baseline where the on-screen text has it.
          await writer.draw(page, line, ...v.at(x, y + size * (0.947 + n * 1.2)), { size, color, bold: m.bold }, v.angle)
        }
      } else if (m.kind === 'image') {
        page.drawImage(await embedDataUrl(doc, m.src!), { x: px, y: py, width: w, height: h, rotate: degrees(v.angle) })
      } else if (m.kind === 'highlight') {
        page.drawRectangle({ x: px, y: py, width: w, height: h, color: hex(color), blendMode: BlendMode.Multiply, rotate: degrees(v.angle) })
      } else if (m.kind === 'box') {
        page.drawRectangle({ x: px, y: py, width: w, height: h, borderColor: hex(color), borderWidth: m.size ?? 2, rotate: degrees(v.angle) })
      } else if (m.kind === 'ink') {
        const pts = m.points!.map(([a, b]) => v.at(x + a * w, y + b * h))
        for (let n = 1; n < pts.length; n++) {
          page.drawLine({ start: { x: pts[n - 1][0], y: pts[n - 1][1] }, end: { x: pts[n][0], y: pts[n][1] }, thickness: m.size ?? 2, color: hex(color), lineCap: LineCapStyle.Round })
        }
      }
    }
    return { outputs: [await savePdf(doc, `${stem(item.name)}-${suffix}.pdf`)] }
  }

export const fillForm: Engine = async ({ items: [item], fields, options }) => {
  const doc = await loadPdf(item)
  const form = doc.getForm()
  for (const [name, value] of Object.entries(fields)) {
    const field = form.getFieldMaybe(name)
    if (field instanceof PDFTextField) {
      const max = field.getMaxLength()
      field.setText(max === undefined ? String(value) : String(value).slice(0, max))
    } else if (field instanceof PDFCheckBox) {
      if (value) field.check()
      else field.uncheck()
    } else if (field instanceof PDFRadioGroup || field instanceof PDFDropdown || field instanceof PDFOptionList) {
      if (value) field.select(String(value))
      else field.clear()
    }
  }
  if (options.flatten) form.flatten()
  return { outputs: [await savePdf(doc, `${stem(item.name)}-filled.pdf`)] }
}
