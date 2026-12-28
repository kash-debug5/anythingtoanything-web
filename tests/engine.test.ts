import { PDFDocument, degrees } from '@cantoo/pdf-lib'
import { describe, expect, it } from 'vitest'
import { stockOf } from '../src/data/stocks'
import { conversions, defaultOptions, toolById, tools } from '../src/data/tools'
import { blankJob, explain, runTool } from '../src/lib/engine'
import { diffText } from '../src/lib/engine/compare'
import { view } from '../src/lib/engine/core'
import { toMarkdown } from '../src/lib/engine/markdown'
import { columnsOf, rankHeadings, type Part } from '../src/lib/engine/officeOut'
import { bytes } from '../src/lib/format'
import { markLink } from '../src/lib/pdfjs'
import { chunks, formatPages, parsePages } from '../src/lib/ranges'
import type { Item, Options } from '../src/types'

async function pdfItem(pages: number, name = 'a.pdf', rotation = 0): Promise<Item> {
  const doc = await PDFDocument.create()
  // Each page has its own width, so pages can be told apart after they move.
  for (let i = 0; i < pages; i++) doc.addPage([100 + i, 200])
  const file = new File([(await doc.save()) as BlobPart], name, { type: 'application/pdf' })
  return { id: name, file, name, kind: 'pdf', rotation, state: 'ready', pageCount: pages }
}
const run = (id: string, items: Item[], options: Options = {}, extra = {}) => runTool(id, { ...blankJob(), items, options: { ...defaultOptions(toolById.get(id)!), ...options }, ...extra }, () => {})
const widths = async (blob: Blob) => (await PDFDocument.load(await blob.arrayBuffer())).getPages().map((p) => Math.round(p.getWidth()) - 99)

describe('page ranges', () => {
  it('reads lists, runs, open ends and reversed runs', () => {
    expect(parsePages('1-3, 7', 10)).toEqual([0, 1, 2, 6])
    expect(parsePages('8-', 10)).toEqual([7, 8, 9])
    expect(parsePages('-2 5', 10)).toEqual([0, 1, 4])
    expect(parsePages('4-2', 10)).toEqual([1, 2, 3])
  })
  it('drops pages outside the file and text it cannot read', () => {
    expect(parsePages('0, 3, 99, abc, -', 5)).toEqual([2])
    expect(parsePages('', 5)).toEqual([])
  })
  it('writes ranges back in short form', () => {
    expect(formatPages([0, 1, 2, 6, 8, 9])).toBe('1-3, 7, 9-10')
    expect(formatPages(parsePages('2-4, 9', 12))).toBe('2-4, 9')
  })
  it('cuts a file into fixed sizes', () => expect(chunks(5, 2)).toEqual([{ from: 1, to: 2 }, { from: 3, to: 4 }, { from: 5, to: 5 }]))
})

describe('page tools', () => {
  it('merges in order and pads to a new sheet', async () => {
    const items = [await pdfItem(3, 'a.pdf'), await pdfItem(2, 'b.pdf')]
    expect(await widths((await run('merge-pdf', items)).outputs[0].blob)).toEqual([1, 2, 3, 1, 2])
    expect((await widths((await run('merge-pdf', items, { even: true })).outputs[0].blob)).length).toBe(6)
  })
  it('splits by range, by size, and into one file', async () => {
    const item = await pdfItem(5)
    const ranges = [{ from: 1, to: 2 }, { from: 5, to: 5 }]
    const two = await run('split-pdf', [item], { ranges })
    expect(await Promise.all(two.outputs.map((o) => widths(o.blob)))).toEqual([[1, 2], [5]])
    expect((await run('split-pdf', [item], { mode: 'every', every: 2 })).outputs).toHaveLength(3)
    expect(await widths((await run('split-pdf', [item], { ranges, merge: true })).outputs[0].blob)).toEqual([1, 2, 5])
  })
  it('removes and extracts pages', async () => {
    const item = await pdfItem(4)
    expect(await widths((await run('remove-pages', [item], { pages: '2-3' })).outputs[0].blob)).toEqual([1, 4])
    expect(await widths((await run('extract-pages', [item], { pages: '2-3' })).outputs[0].blob)).toEqual([2, 3])
    await expect(run('remove-pages', [item], { pages: '1-' })).rejects.toThrow('every page')
  })
  it('organizes across files with blank pages', async () => {
    const a = await pdfItem(2, 'a.pdf')
    const pages = [{ id: '1', itemId: 'a.pdf', index: 1, rotation: 90 }, { id: '2', itemId: null, index: 0, rotation: 0 }, { id: '3', itemId: 'a.pdf', index: 0, rotation: 0 }]
    const doc = await PDFDocument.load(await (await run('organize-pdf', [a], {}, { pages })).outputs[0].blob.arrayBuffer())
    expect(doc.getPageCount()).toBe(3)
    expect(doc.getPage(0).getRotation().angle).toBe(90)
  })
  it('adds the angle of one card to the angle for all files', async () => {
    const doc = await PDFDocument.load(await (await run('rotate-pdf', [await pdfItem(1, 'a.pdf', -90)], { angle: '180' })).outputs[0].blob.arrayBuffer())
    expect(doc.getPage(0).getRotation().angle).toBe(90)
  })
})

describe('security', () => {
  it('locks a file and opens it again only with the password', async () => {
    const locked = (await run('protect-pdf', [await pdfItem(2)], { password: 'pear', confirm: 'pear' })).outputs[0]
    const file = new File([locked.blob], 'locked.pdf')
    await expect(PDFDocument.load(await file.arrayBuffer())).rejects.toThrow()
    const item: Item = { ...(await pdfItem(1)), file, password: 'pear' }
    const open = (await run('unlock-pdf', [item])).outputs[0]
    const doc = await PDFDocument.load(await open.blob.arrayBuffer())
    expect([doc.isEncrypted, doc.getPageCount()]).toEqual([false, 2])
  })
  it('leaves no lock behind when another tool edits a protected file', async () => {
    const locked = (await run('protect-pdf', [await pdfItem(2)], { password: 'pear', confirm: 'pear' })).outputs[0]
    const item: Item = { ...(await pdfItem(1)), file: new File([locked.blob], 'locked.pdf'), password: 'pear' }
    const turned = (await run('rotate-pdf', [item], { angle: '90' })).outputs[0]
    const doc = await PDFDocument.load(await turned.blob.arrayBuffer())
    expect(doc.getPage(0).getRotation().angle).toBe(90)
  })
})

describe('placing things on a page', () => {
  it.each([0, 90, 180, 270])('keeps the reader\'s top left at the top left when turned %i degrees', async (angle) => {
    const page = (await PDFDocument.create()).addPage([200, 300])
    page.setRotation(degrees(angle))
    const v = view(page)
    expect([v.w, v.h]).toEqual(angle % 180 ? [300, 200] : [200, 300])
    const corners = { 0: [0, 300], 90: [0, 0], 180: [200, 0], 270: [200, 300] } as Record<number, number[]>
    expect(v.at(0, 0).map((n) => n + 0)).toEqual(corners[angle])
    // Moving right on screen must follow the direction text is drawn in.
    const [x0, y0] = v.at(0, 0)
    const [x1, y1] = v.at(10, 0)
    const turned = [Math.cos((angle * Math.PI) / 180), Math.sin((angle * Math.PI) / 180)]
    expect([Math.round(x1 - x0) + 0, Math.round(y1 - y0) + 0]).toEqual(turned.map((n) => Math.round(10 * n) + 0))
  })
})

describe('text tools', () => {
  it('counts a replaced word as one change', () => {
    expect(diffText('the red door', 'the blue door').changes).toBe(1)
    expect(diffText('same', 'same').changes).toBe(0)
  })
  it('writes headings, lists, tables and links as Markdown', () => {
    const p = (text: string, level: 0 | 1 | 2 = 0, bold = false) => ({ text, level, bold, size: 10 })
    const linked = markLink('Read the seed guide today', 9 / 25, 19 / 25, 0)
    const md = toMarkdown([p('Seeds', 1), p('A * B_c'), p('• One'), p('• Two'), { table: [['Name', 'Lent'], ['Bean', 'a|b']], head: true }, p(linked)], ['https://example.com/a(b)'])
    expect(md).toBe('# Seeds\n\nA \\* B\\_c\n\n- One\n- Two\n\n| Name | Lent |\n| --- | --- |\n| Bean | a\\|b |\n\nRead the [seed guide](https://example.com/a%28b%29) today')
  })
  it('ranks headings by size across all pages', () => {
    const p = (text: string, size: number): Part => ({ text, size, bold: false, level: 0 })
    const pages = [[p('Report', 26), p('Body text that is long enough to be the usual size.', 11)], [p('Section', 16), p('More body text on the second page of it.', 11), p('Detail', 14)]]
    rankHeadings(pages)
    expect(pages.flat().map((x) => 'level' in x && x.level)).toEqual([1, 0, 2, 0, 3])
  })
  it('groups table cells into columns', () => {
    const cols = columnsOf([[{ x: 10, end: 60 }, { x: 100, end: 140 }], [{ x: 10, end: 40 }, { x: 120, end: 141 }]])
    expect(cols).toHaveLength(2)
  })
})

describe('tool list', () => {
  it('only points to tools that exist', () => {
    for (const t of tools) for (const id of t.next) expect(toolById.has(id), `${t.id} -> ${id}`).toBe(true)
    for (const [, , id] of conversions) expect(toolById.has(id)).toBe(true)
  })
  it('gives every tool a paper colour', () => tools.forEach((t) => expect(stockOf(t)).toMatch(/^var\(--/)))
  it('explains library errors in plain words', () => {
    expect(explain(new Error('Input document to `PDFDocument.load` is encrypted'))).toContain('locked')
    expect(explain(new Error('No PDF header found'))).toContain('Repair')
  })
  it('shows sizes without surprises', () => expect([bytes(999), bytes(1000), bytes(1_449_472), bytes(999_900)]).toEqual(['999 B', '1.0 KB', '1.4 MB', '1.0 MB']))
})
