import type { Engine, Item, Output } from '../../types'
import { stem } from '../format'
import { openBytes, readLines, type Doc } from '../pdfjs'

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
