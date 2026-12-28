import { PDFDocument, type PDFDocument as Doc } from '@cantoo/pdf-lib'
import type { Engine, Item, Output, Range } from '../../types'
import { count, stem } from '../format'
import { chunks, parsePages, rangeIndexes } from '../ranges'
import { allPages, breathe, loadPdf, pagesFrom, pickPages, rangeName, savePdf, turn } from './core'

export const merge: Engine = async ({ items, options }, progress) => {
  const out = await PDFDocument.create()
  for (const [i, item] of items.entries()) {
    progress(i / items.length, item.name)
    const doc = await loadPdf(item)
    for (const page of await out.copyPages(doc, allPages(doc))) {
      turn(page, item.rotation)
      out.addPage(page)
    }
    if (options.even && i < items.length - 1 && out.getPageCount() % 2) {
      const { width, height } = out.getPage(out.getPageCount() - 1).getSize()
      out.addPage([width, height])
    }
    await breathe()
  }
  return { outputs: [await savePdf(out, `${stem(items[0].name)}-merged.pdf`)], note: `${count(out.getPageCount(), 'page')} from ${count(items.length, 'file')}.` }
}

export const split: Engine = async ({ items: [item], options }, progress) => {
  const doc = await loadPdf(item)
  const total = doc.getPageCount()
  const ranges = options.mode === 'every' ? chunks(total, Number(options.every)) : (options.ranges as Range[])
  const groups = ranges.map((r) => rangeIndexes(r, total)).filter((g) => g.length)
  if (!groups.length) throw new Error(`None of these ranges are in the file. It has ${count(total, 'page')}.`)
  if (options.merge && options.mode !== 'every') {
    return { outputs: [await savePdf(await pickPages(doc, groups.flat()), `${stem(item.name)}-ranges.pdf`)] }
  }
  const outputs: Output[] = []
  for (const [i, group] of groups.entries()) {
    progress(i / groups.length, rangeName(group))
    outputs.push(await savePdf(await pickPages(doc, group), `${stem(item.name)} ${rangeName(group)}.pdf`))
    await breathe()
  }
  return { outputs }
}

export const remove: Engine = async ({ items: [item], options }) => {
  const doc = await loadPdf(item)
  const drop = new Set(pagesFrom(options.pages, doc))
  const keep = allPages(doc).filter((i) => !drop.has(i))
  if (!drop.size) throw new Error(`Those pages are not in the file. It has ${count(doc.getPageCount(), 'page')}.`)
  if (!keep.length) throw new Error('That would remove every page. Leave at least one.')
  return { outputs: [await savePdf(await pickPages(doc, keep), `${stem(item.name)}-trimmed.pdf`)], note: `${count(drop.size, 'page')} removed, ${keep.length} left.` }
}

export const extract: Engine = async ({ items: [item], options }) => {
  const doc = await loadPdf(item)
  const chosen = parsePages(String(options.pages), doc.getPageCount())
  if (!chosen.length) throw new Error(`Those pages are not in the file. It has ${count(doc.getPageCount(), 'page')}.`)
  if (options.merge) return { outputs: [await savePdf(await pickPages(doc, chosen), `${stem(item.name)}-extract.pdf`)] }
  const outputs: Output[] = []
  for (const i of chosen) outputs.push(await savePdf(await pickPages(doc, [i]), `${stem(item.name)} page ${i + 1}.pdf`))
  return { outputs }
}

export const organize: Engine = async ({ items, pages }, progress) => {
  const out = await PDFDocument.create()
  const byId = new Map<string, Item>(items.map((i) => [i.id, i]))
  const docs = new Map<string, Doc>()
  let size: [number, number] = [595.28, 841.89]
  for (const [n, ref] of pages.entries()) {
    if (n % 10 === 0) {
      progress(n / pages.length)
      await breathe()
    }
    if (!ref.itemId) {
      turn(out.addPage(size), ref.rotation)
      continue
    }
    let doc = docs.get(ref.itemId)
    if (!doc) docs.set(ref.itemId, (doc = await loadPdf(byId.get(ref.itemId)!)))
    const [page] = await out.copyPages(doc, [ref.index])
    turn(page, ref.rotation)
    out.addPage(page)
    const s = page.getSize()
    size = [s.width, s.height]
  }
  return { outputs: [await savePdf(out, `${stem(items[0].name)}-organized.pdf`)], note: count(pages.length, 'page') + '.' }
}

export const rotate: Engine = async ({ items, options }, progress) => {
  const outputs: Output[] = []
  for (const [i, item] of items.entries()) {
    progress(i / items.length, item.name)
    const doc = await loadPdf(item)
    for (const page of doc.getPages()) turn(page, item.rotation + Number(options.angle))
    outputs.push(await savePdf(doc, `${stem(item.name)}-rotated.pdf`))
  }
  return { outputs }
}
