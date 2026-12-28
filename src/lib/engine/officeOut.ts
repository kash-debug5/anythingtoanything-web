import type { Engine, Item, Output } from '../../types'
import { stem } from '../format'
import { openBytes, readLines, renderPage, toBlob, toParagraphs, type Doc, type Line, type Paragraph as Para } from '../pdfjs'

export async function eachPage(items: Item[], progress: (f: number, l?: string) => void, open: (item: Item) => Promise<{ page: (doc: Doc, p: number) => Promise<void>; end: () => Promise<Output> }>) {
  const outputs: Output[] = []
  for (const [i, item] of items.entries()) {
    const doc = await openBytes(new Uint8Array(await item.file.arrayBuffer()), item.password)
    const job = await open(item)
    for (let p = 0; p < doc.numPages; p++) {
      progress((i + p / doc.numPages) / items.length, `Page ${p + 1} of ${doc.numPages}`)
      await job.page(doc, p)
    }
    outputs.push(await job.end())
    await doc.loadingTask.destroy()
  }
  return outputs
}

/** Separates running text from tables: two or more rows in a line that each hold several cells. */
export function splitTables(lines: Line[]): ({ lines: Line[] } | { rows: Line[] })[] {
  const out: ({ lines: Line[] } | { rows: Line[] })[] = []
  for (let i = 0; i < lines.length; ) {
    let end = i
    while (end < lines.length && lines[end].cells.length > 1 && !/^[•◦▪‣]|^\d{1,3}[.)]$/.test(lines[end].cells[0].text.trim())) end++
    if (end - i >= 2 && columnsOf(lines.slice(i, end).map((l) => l.cells)).length > 1) {
      out.push({ rows: lines.slice(i, end) })
      i = end
      continue
    }
    const last = out.at(-1)
    if (last && 'lines' in last) last.lines.push(lines[i])
    else out.push({ lines: [lines[i]] })
    i++
  }
  return out
}

export type Level = 0 | 1 | 2 | 3
export type Part = (Para & { level: Level }) | { table: string[][]; head: boolean }

/** A page as paragraphs and tables. */
export function outline(lines: Line[]): Part[] {
  return splitTables(lines).flatMap((x): Part[] => {
    if ('lines' in x) return toParagraphs(x.lines).map((p) => ({ ...p, level: 0 }))
    const cols = columnsOf(x.rows.map((r) => r.cells))
    const table = x.rows.map((row) => cols.map((_, c) => row.cells.filter((cell) => cols.findIndex((k) => cell.x < k.end) === c).map((cell) => cell.text.trim()).join(' ')))
    return [{ table, head: x.rows[0].bold }]
  })
}

/** Finds the headings of a whole file: short text set larger than most of the words, the largest size first. */
export function rankHeadings(pages: Part[][]) {
  const paras = pages.flat().flatMap((p) => ('table' in p ? [] : [p]))
  const words = new Map<number, number>()
  for (const p of paras) words.set(Math.round(p.size), (words.get(Math.round(p.size)) ?? 0) + p.text.length)
  const body = [...words].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0
  const isHeading = (p: Para) => p.text.length < 140 && p.size > body * 1.2
  const sizes = [...new Set(paras.filter(isHeading).map((p) => Math.round(p.size)))].sort((a, b) => b - a)
  for (const p of paras) p.level = isHeading(p) ? (Math.min(3, sizes.indexOf(Math.round(p.size)) + 1) as Level) : 0
}

export const pdfToWord: Engine = async ({ items }, progress) => {
  const { Document, HeadingLevel, ImageRun, Packer, PageBreak, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } = await import('docx')
  let pictures = 0
  const outputs = await eachPage(items, progress, async (item) => {
    const pages: (Part[] | InstanceType<typeof Paragraph>)[] = []
    const margins = { top: 60, bottom: 60, left: 100, right: 100 }
    const block = (part: Part) => {
      if ('table' in part) {
        const cell = (text: string, bold: boolean) => new TableCell({ margins, children: [new Paragraph({ children: [new TextRun({ text, bold })] })] })
        return [
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: part.table.map((row, r) => new TableRow({ children: row.map((text) => cell(text, !r && part.head)) })),
          }),
          new Paragraph({ spacing: { after: 120 } }),
        ]
      }
      const bullet = /^[•◦▪‣]\s*/.exec(part.text)
      return [
        new Paragraph({
          heading: [undefined, HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3][part.level],
          bullet: bullet ? { level: 0 } : undefined,
          spacing: { after: 120 },
          children: [new TextRun({ text: bullet ? part.text.slice(bullet[0].length) : part.text, bold: part.bold, size: Math.round(Math.max(6, Math.min(72, part.size)) * 2) })],
        }),
      ]
    }
    return {
      async page(doc, p) {
        const parts = outline(await readLines(doc, p))
        if (!parts.length) {
          pictures++
          const canvas = await renderPage(doc, p, 2)
          const data = await (await toBlob(canvas, 'image/jpeg', 0.88)).arrayBuffer()
          const width = 600
          pages.push(new Paragraph({ children: [new ImageRun({ type: 'jpg', data, transformation: { width, height: Math.round((width * canvas.height) / canvas.width) } })] }))
          return
        }
        pages.push(parts)
      },
      async end() {
        rankHeadings(pages.filter((p) => Array.isArray(p)))
        const children = pages.flatMap((page, n) => [
          ...(n ? [new Paragraph({ children: [new PageBreak()] })] : []),
          ...(Array.isArray(page) ? page.flatMap(block) : [page]),
        ])
        const doc = new Document({ sections: [{ children }] })
        return { name: `${stem(item.name)}.docx`, blob: await Packer.toBlob(doc) }
      },
    }
  })
  return { outputs, note: pictures ? `${pictures === 1 ? 'One page had' : `${pictures} pages had`} no text and went in as ${pictures === 1 ? 'an image' : 'images'}. Run OCR first to get editable words.` : undefined }
}

export const pdfToPowerpoint: Engine = async ({ items }, progress) => {
  const { default: Pptx } = await import('pptxgenjs')
  const outputs = await eachPage(items, progress, async (item) => {
    const deck = new Pptx()
    let set = false
    let [W, H] = [10, 5.625]
    return {
      async page(doc, p) {
        const v = (await doc.getPage(p + 1)).getViewport({ scale: 1 })
        if (!set) {
          // The first page decides the slide size. Others are centred on it.
          ;[W, H] = [v.width / 72, v.height / 72]
          deck.defineLayout({ name: 'page', width: W, height: H })
          deck.layout = 'page'
          set = true
        }
        const canvas = await renderPage(doc, p, 2.2)
        const k = Math.min(W / (v.width / 72), H / (v.height / 72))
        const w = (v.width / 72) * k
        const h = (v.height / 72) * k
        deck.addSlide().addImage({ data: canvas.toDataURL('image/jpeg', 0.9), x: (W - w) / 2, y: (H - h) / 2, w, h })
      },
      async end() {
        return { name: `${stem(item.name)}.pptx`, blob: (await deck.write({ outputType: 'blob' })) as Blob }
      },
    }
  })
  return { outputs }
}

/** Groups the left edges of cells on a page into columns. */
export function columnsOf(rows: { x: number; end: number }[][]) {
  const multi = rows.filter((r) => r.length > 1)
  const spans = (multi.length ? multi : rows).flat().sort((a, b) => a.x - b.x)
  const cols: { x: number; end: number }[] = []
  for (const s of spans) {
    const last = cols.at(-1)
    // Cells that overlap sideways share a column, so right-aligned numbers stay together.
    if (last && s.x < last.end - 1) last.end = Math.max(last.end, s.end)
    else cols.push({ x: s.x, end: s.end })
  }
  return cols
}

const asNumber = (text: string) => {
  const plain = text.replace(/[,\s]/g, '')
  return /^-?\d+(\.\d+)?$/.test(plain) && !/^-?0\d/.test(plain) && plain.length < 16 ? Number(plain) : null
}

export const pdfToExcel: Engine = async ({ items }, progress) => {
  const { default: writeXlsx } = await import('write-excel-file/browser')
  let found = 0
  const outputs = await eachPage(items, progress, async (item) => {
    const sheets: { data: ({ value: string | number; fontWeight?: 'bold' } | null)[][]; sheet: string; columns: { width: number }[] }[] = []
    return {
      async page(doc, p) {
        const lines = await readLines(doc, p)
        const cols = columnsOf(lines.map((l) => l.cells))
        const data = lines.map((line) => {
          const row: ({ value: string | number; fontWeight?: 'bold' } | null)[] = cols.map(() => null)
          for (const cell of line.cells) {
            const mid = (cell.x + cell.end) / 2
            let at = line.cells.length === 1 ? cols.findIndex((c) => cell.x < c.end) : cols.findIndex((c) => mid >= c.x - 1 && mid <= c.end + 1)
            if (at < 0) at = cols.reduce((best, c, i) => (Math.abs(c.x - cell.x) < Math.abs(cols[best].x - cell.x) ? i : best), 0)
            const text = cell.text.trim()
            const n = asNumber(text)
            const before = row[at]
            row[at] = before ? { ...before, value: `${before.value} ${text}` } : { value: n ?? text, fontWeight: line.bold ? 'bold' : undefined }
          }
          found += line.cells.length
          return row
        })
        const width = (c: number) => Math.min(48, Math.max(8, ...data.filter((r) => r.filter(Boolean).length > 1).map((r) => String(r[c]?.value ?? '').length + 2)))
        sheets.push({ data: data.length ? data : [[null]], sheet: `Page ${p + 1}`, columns: cols.map((_, c) => ({ width: width(c) })) })
      },
      async end() {
        return { name: `${stem(item.name)}.xlsx`, blob: await writeXlsx(sheets).toBlob() }
      },
    }
  })
  if (!found) throw new Error('There is no text to turn into rows. If this is a scan, run OCR first.')
  return { outputs }
}

export const pdfToText: Engine = async ({ items }, progress) => {
  const all: string[] = []
  const outputs = await eachPage(items, progress, async (item) => {
    const pages: string[] = []
    return {
      async page(doc, p) {
        pages.push(toParagraphs(await readLines(doc, p)).map((x) => x.text).join('\n\n'))
      },
      async end() {
        const text = pages.join('\n\n\n').trim()
        all.push(text)
        return { name: `${stem(item.name)}.txt`, blob: new Blob([text], { type: 'text/plain' }) }
      },
    }
  })
  const text = all.join('\n\n\n').trim()
  if (!text) throw new Error('There is no text in this PDF. If it is a scan, run OCR first.')
  return { outputs, text }
}
