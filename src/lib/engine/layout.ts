import { PDFDocument, type PDFPage } from '@cantoo/pdf-lib'
import { Writer, embedDataUrl, hex, toCanvas } from './core'

export interface Run {
  text: string
  bold?: boolean
  italic?: boolean
}
export type Block =
  | { type: 'text'; runs: Run[]; size: number; before: number; indent?: number; marker?: string; mono?: boolean }
  | { type: 'image'; src: string }
  | { type: 'table'; rows: Run[][][] }
  | { type: 'rule' }
  | { type: 'break' }

const headings: Record<string, number> = { H1: 24, H2: 19, H3: 15.5, H4: 13, H5: 12, H6: 11 }
const containers = new Set(['DIV', 'SECTION', 'ARTICLE', 'MAIN', 'HEADER', 'FOOTER', 'BODY', 'ASIDE', 'NAV', 'FIGURE', 'FORM', 'BLOCKQUOTE', 'DL', 'DETAILS'])
const ignored = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'svg', 'BUTTON', 'INPUT', 'SELECT', 'IFRAME', 'VIDEO', 'AUDIO', 'HEAD'])

function runsOf(node: Node, bold = false, italic = false, out: Run[] = []): Run[] {
  for (const child of node.childNodes) {
    if (child.nodeType === Node.TEXT_NODE) {
      const text = child.textContent!.replace(/\s+/g, ' ')
      if (text) out.push({ text, bold, italic })
    } else if (child instanceof Element && !ignored.has(child.tagName)) {
      if (child.tagName === 'BR') out.push({ text: '\n' })
      else if (!['UL', 'OL', 'TABLE', 'IMG'].includes(child.tagName)) runsOf(child, bold || /^(B|STRONG|TH)$/.test(child.tagName), italic || /^(I|EM|CITE)$/.test(child.tagName), out)
    }
  }
  return out
}

/** Reads HTML into a simple list of blocks. Only inline (data:) images are used; nothing is fetched. */
export function htmlToBlocks(html: string): Block[] {
  const body = new DOMParser().parseFromString(html, 'text/html').body
  const out: Block[] = []
  const say = (runs: Run[], size = 11, before = 7, extra = {}) => {
    if (runs.some((r) => r.text.trim())) out.push({ type: 'text', runs, size, before, ...extra })
  }
  const walk = (el: Element, depth = 0) => {
    let loose: Node[] = []
    const flush = () => {
      if (loose.length) {
        const span = document.createElement('span')
        loose.forEach((n) => span.append(n.cloneNode(true)))
        say(runsOf(span))
      }
      loose = []
    }
    for (const child of el.childNodes) {
      if (!(child instanceof Element)) {
        loose.push(child)
        continue
      }
      const tag = child.tagName
      if (ignored.has(tag)) continue
      const isBlock = tag in headings || containers.has(tag) || ['P', 'UL', 'OL', 'TABLE', 'PRE', 'HR', 'IMG', 'DT', 'DD', 'FIGCAPTION'].includes(tag)
      if (!isBlock) {
        loose.push(child)
        continue
      }
      flush()
      if (tag in headings) say(runsOf(child, true), headings[tag], headings[tag])
      else if (tag === 'UL' || tag === 'OL') {
        let n = Number(child.getAttribute('start') ?? 1)
        for (const li of child.children) {
          if (li.tagName !== 'LI') continue
          say(runsOf(li), 11, 3, { indent: 18 * (depth + 1), marker: tag === 'OL' ? `${n++}.` : '•' })
          for (const nested of li.querySelectorAll(':scope > ul, :scope > ol')) {
            const box = document.createElement('div')
            box.append(nested.cloneNode(true))
            walk(box, depth + 1)
          }
        }
      } else if (tag === 'TABLE') {
        const rows = [...child.querySelectorAll('tr')].map((tr) => [...tr.children].map((td) => runsOf(td, td.tagName === 'TH')))
        if (rows.some((r) => r.length)) out.push({ type: 'table', rows })
      } else if (tag === 'IMG') {
        const src = child.getAttribute('src') ?? ''
        if (src.startsWith('data:image/')) out.push({ type: 'image', src })
      } else if (tag === 'HR') out.push({ type: 'rule' })
      else if (tag === 'PRE') for (const line of child.textContent!.split('\n')) say([{ text: line || ' ' }], 9.5, 0)
      else {
        const direct = tag === 'P' && !child.querySelector('img')
        if (direct) say(runsOf(child))
        else walk(child, depth)
      }
    }
    flush()
  }
  walk(body)
  return out
}

type Word = Run & { w: number }

/** Sets blocks on pages of the given size, breaking lines and pages as needed. */
export async function setBlocks(doc: PDFDocument, blocks: Block[], [pw, ph]: [number, number], margin = 54) {
  const writer = await Writer.for(doc)
  const width = pw - margin * 2
  let page: PDFPage = doc.addPage([pw, ph])
  let y = margin
  const newPage = () => {
    page = doc.addPage([pw, ph])
    y = margin
  }

  const wrap = (runs: Run[], size: number, room: number): Word[][] => {
    const lines: Word[][] = [[]]
    let used = 0
    for (const run of runs) {
      for (const bit of run.text.split(/(\n|(?<= )|(?<=[\u2E80-\u9FFF\uAC00-\uD7AF]))/)) {
        if (!bit) continue
        if (bit === '\n') {
          lines.push([])
          used = 0
          continue
        }
        let text = bit
        for (;;) {
          const w = writer.width(text, { size, ...run })
          if (used + writer.width(text.trimEnd(), { size, ...run }) <= room) {
            if (used || text.trim()) {
              lines.at(-1)!.push({ ...run, text, w })
              used += w
            }
            break
          }
          if (used) {
            lines.push([])
            used = 0
            continue
          }
          // One word wider than the line: cut it where it fits.
          let cut = Math.max(1, Math.floor((text.length * room) / w))
          while (cut > 1 && writer.width(text.slice(0, cut), { size, ...run }) > room) cut--
          lines.at(-1)!.push({ ...run, text: text.slice(0, cut), w: room })
          lines.push([])
          text = text.slice(cut)
          if (!text) break
        }
      }
    }
    return lines
  }
  const put = async (words: Word[], x: number, base: number, size: number) => {
    // Join neighbours that share a style, so text copies out as whole phrases.
    for (let i = 0; i < words.length; ) {
      const { bold, italic } = words[i]
      let text = ''
      let w = 0
      while (i < words.length && words[i].bold === bold && words[i].italic === italic) {
        text += words[i].text
        w += words[i++].w
      }
      await writer.draw(page, text.trimEnd(), x, ph - base, { size, bold, italic, color: '#15173a' })
      x += w
    }
  }

  for (const block of blocks) {
    if (block.type === 'break') {
      if (y > margin) newPage()
    } else if (block.type === 'rule') {
      y += 10
      page.drawLine({ start: { x: margin, y: ph - y }, end: { x: pw - margin, y: ph - y }, thickness: 0.75, color: hex('#b9bccf') })
      y += 6
    } else if (block.type === 'image') {
      let image
      try {
        image = /^data:image\/(png|jpe?g)/.test(block.src) ? await embedDataUrl(doc, block.src) : await embedDataUrl(doc, (await toCanvas(await (await fetch(block.src)).blob())).toDataURL('image/png'))
      } catch {
        continue
      }
      const k = Math.min(1, width / (image.width * 0.75), (ph - margin * 2) / (image.height * 0.75)) * 0.75
      const h = image.height * k
      if (y + h + 8 > ph - margin && y > margin) newPage()
      y += 8
      page.drawImage(image, { x: margin, y: ph - y - h, width: image.width * k, height: h })
      y += h + 4
    } else if (block.type === 'text') {
      const { size, indent = 0 } = block
      const lead = size * 1.42
      if (y > margin) y += block.before
      const lines = wrap(block.runs, size, width - indent)
      // Keep a heading with at least the start of what follows.
      if (size > 13 && y + lead * lines.length + 40 > ph - margin) newPage()
      for (const [i, line] of lines.entries()) {
        if (y + lead > ph - margin) newPage()
        if (!i && block.marker) await writer.draw(page, block.marker, margin + indent - 14, ph - y - size, { size, color: '#15173a' })
        await put(line, margin + indent, y + size, size)
        y += lead
      }
    } else {
      const cols = Math.max(...block.rows.map((r) => r.length))
      const size = cols > 9 ? 7 : cols > 6 ? 8.5 : 10
      const pad = 5
      const sample = block.rows.slice(0, 200)
      const natural = Array.from({ length: cols }, (_, c) => Math.min(width * 0.6, Math.max(18, ...sample.map((r) => (r[c] ?? []).reduce((n, run) => n + writer.width(run.text.trim(), { size, ...run }), 0) + pad * 2 + 2))))
      const total = natural.reduce((a, b) => a + b, 0)
      const widths = natural.map((n) => (n * width) / Math.max(total, width * 0.5))
      y += 10
      for (const [r, row] of block.rows.entries()) {
        const cells = widths.map((w, c) => wrap(row[c] ?? [], size, w - pad * 2))
        const h = Math.min(Math.max(...cells.map((c) => c.length)) * size * 1.35 + pad * 2, ph - margin * 2)
        // The first row is usually a heading, so it needs room for a row below it.
        if (y + h * (r === 0 && block.rows.length > 1 ? 2 : 1) > ph - margin && y > margin) newPage()
        let x = margin
        for (const [c, lines] of cells.entries()) {
          page.drawRectangle({ x, y: ph - y - h, width: widths[c], height: h, borderColor: hex('#b9bccf'), borderWidth: 0.6 })
          for (const [n, line] of lines.entries()) {
            const base = y + pad + size * (0.95 + n * 1.35)
            if (base < y + h) await put(line, x + pad, base, size)
          }
          x += widths[c]
        }
        y += h
      }
      y += 8
    }
  }
}
