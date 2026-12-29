import type { FileChild, IRunOptions } from 'docx'
import type { Engine, Item, Output } from '../../types'
import { stem } from '../format'
import { openBytes, renderPage, toBlob, type Doc } from '../pdfjs'
import { breathe } from './core'
import { blocksOf, bulletAt, drawWithout, drawingsOf, gridsOf, inside, lined, linesOf, markRuns, readScene, sharp, spacing, strips, thin, type Block, type Box, type Run, type Scene } from './scene'

/* PDF to Word and PowerPoint, keeping fonts, sizes, colours, pictures and places. */
const twips = (pt: number) => Math.round(pt * 20)
const px = (pt: number) => (pt * 96) / 72
const white = (c: string) => /^#(fff|f[c-f]f[c-f]f[c-f])$/i.test(c)
const ink = (c: string) => (/^#[\da-f]{6}$/i.test(c) ? c.slice(1).toUpperCase() : '000000')

/** Flat drawings stay exact as PNG. Photos would be huge that way, so they go in as JPEG with the least loss. */
async function pack(canvas: HTMLCanvasElement): Promise<{ data: ArrayBuffer; type: 'png' | 'jpg'; blob: Blob }> {
  const png = await toBlob(canvas, 'image/png')
  const blob = png.size > 900_000 ? await toBlob(canvas, 'image/jpeg', 0.95) : png
  const best = blob.size < png.size * 0.7 ? blob : png
  return { data: await best.arrayBuffer(), type: best === png ? 'png' : 'jpg', blob: best }
}

function crop(from: HTMLCanvasElement, scale: number, b: Box) {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(b.w * scale))
  canvas.height = Math.max(1, Math.round(b.h * scale))
  canvas.getContext('2d')!.drawImage(from, b.x * scale, b.y * scale, b.w * scale, b.h * scale, 0, 0, canvas.width, canvas.height)
  return canvas
}

/** True when nothing but white is left on the page. */
function blank(canvas: HTMLCanvasElement) {
  const small = document.createElement('canvas')
  small.width = small.height = 400
  const ctx = small.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(canvas, 0, 0, 400, 400)
  return ctx.getImageData(0, 0, 400, 400).data.every((v) => v > 253)
}

async function pages(items: Item[], progress: (f: number, l?: string) => void, open: () => Promise<{ page: (doc: Doc, p: number) => Promise<void>; end: (name: string) => Promise<Output> }>) {
  const outputs: Output[] = []
  for (const [i, item] of items.entries()) {
    const doc = await openBytes(new Uint8Array(await item.file.arrayBuffer()), item.password)
    const job = await open()
    for (let p = 0; p < doc.numPages; p++) {
      progress((i + p / doc.numPages) / items.length, `Page ${p + 1} of ${doc.numPages}`)
      await job.page(doc, p)
      await breathe()
    }
    outputs.push(await job.end(stem(item.name)))
    await doc.loadingTask.destroy()
  }
  return outputs
}

/** Line height each font asks for, as a share of its size. */
const font: Record<string, number> = { Calibri: 1.221, 'Segoe UI': 1.33, Tahoma: 1.207, 'Palatino Linotype': 1.35, Garamond: 1.125, 'Century Gothic': 1.226, 'Trebuchet MS': 1.161, Consolas: 1.17, Arial: 1.15, 'Times New Roman': 1.15, Cambria: 1.172, 'Courier New': 1.133, Verdana: 1.215, Georgia: 1.136 }

const scans = (n: number) => (n ? `${n === 1 ? 'One page had' : `${n} pages had`} no text and went in as ${n === 1 ? 'an image' : 'images'}. Run OCR first to get editable words.` : undefined)

type Part = Box & { make: (l: number, r: number) => Promise<FileChild> }
type Group = { parts: Part[]; cuts: [number, number][]; y: number; end: number }

/** Splits a page into bands from top to bottom. A band is one flow, or columns side by side. */
export function bandsOf(parts: Part[]): Group[] {
  const byY = [...parts].sort((a, b) => a.y - b.y || a.x - b.x)
  const bands: Part[][] = []
  let end = -1
  for (const p of byY) {
    if (!bands.length || p.y >= end - 1.5) bands.push([])
    bands.at(-1)!.push(p)
    end = Math.max(end, p.y + p.h)
  }
  const group = (list: Part[]): Group => ({ parts: list, cuts: strips(list), y: Math.min(...list.map((p) => p.y)), end: Math.max(...list.map((p) => p.y + p.h)) })
  const out: Group[] = []
  for (const band of bands) {
    const next = group(band)
    const last = out.at(-1)
    if (last) {
      if (!last.cuts.length && !next.cuts.length) {
        out[out.length - 1] = group([...last.parts, ...next.parts])
        // Two flows joined can never leave a strip between them unless they stand apart sideways.
        out[out.length - 1].cuts = []
        continue
      }
      const both = group([...last.parts, ...next.parts])
      const same = both.cuts.length && both.cuts.length === Math.max(last.cuts.length, next.cuts.length)
      if (last.cuts.length && same && (next.cuts.length || tall(last))) {
        out[out.length - 1] = both
        continue
      }
    }
    out.push(next)
  }
  // A paragraph above real columns, as wide as one of them, begins that column.
  for (let i = 1; i < out.length; i++) {
    const [above, below] = [out[i - 1], out[i]]
    if (above.cuts.length || !tall(below)) continue
    const list = [...above.parts].sort((a, b) => a.y - b.y)
    const moved: Part[] = []
    while (list.length) {
      const p = list.at(-1)!
      if (p.w < s4(below) || strips([...below.parts, ...moved, p]).length !== below.cuts.length) break
      moved.push(list.pop()!)
    }
    if (!moved.length) continue
    out[i] = group([...moved, ...below.parts])
    if (list.length) out[i - 1] = group(list), (out[i - 1].cuts = [])
    else out.splice(i - 1, 1), i--
  }
  return out
}
const columnsOf = (g: Group) => {
  const starts = [-Infinity, ...g.cuts.map(([, x]) => x - 0.5)]
  return starts.map((x, i) => g.parts.filter((p) => p.x >= x && p.x < (starts[i + 1] ?? Infinity)).sort((a, b) => a.y - b.y || a.x - b.x))
}
const s4 = (g: Group) => Math.min(...columnsOf(g).map((c) => Math.max(...c.map((p) => p.w)))) * 0.6
/** Newspaper columns: long, and filled from side to side. */
const tall = (g: Group) => g.cuts.length > 0 && g.cuts.length < 4 && g.end - g.y > 150 && columnsOf(g).every((c) => c.reduce((n, p) => n + p.h, 0) > 60 && Math.max(...c.map((p) => p.w)) > 130)

const xml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

export const pdfToWord: Engine = async ({ items, options }, progress) => {
  const docx = await import('docx')
  const { AlignmentType, BorderStyle, Column, ColumnBreak, Document, ExternalHyperlink, HeadingLevel, HorizontalPositionRelativeFrom, ImageRun, ImportedXmlComponent, LevelFormat, LineRuleType, Packer, Paragraph, SectionType, ShadingType, Table, TableCell, TableLayoutType, TableRow, TextRun, TextWrappingType, VerticalPositionRelativeFrom, WidthType } = docx
  const align = { left: AlignmentType.LEFT, center: AlignmentType.CENTER, right: AlignmentType.RIGHT, justify: AlignmentType.JUSTIFIED }
  const exact = (pt: number) => ({ before: 0, after: 0, line: twips(Math.max(1, pt)), lineRule: LineRuleType.EXACT })
  const none = { style: BorderStyle.NONE, size: 0, color: 'auto' }
  const open = { top: none, bottom: none, left: none, right: none }
  let empty = 0
  let boxed = 0

  const style = (r: Run, extra: IRunOptions = {}): IRunOptions => ({
    font: r.family,
    size: Math.max(2, Math.round(r.size * 2)),
    bold: r.bold || undefined,
    italics: r.italic || undefined,
    color: ink(r.color),
    underline: r.underline ? {} : undefined,
    strike: r.strike || undefined,
    shading: r.back ? { type: ShadingType.CLEAR, fill: ink(r.back) } : undefined,
    position: r.raise ? `${Math.round(r.raise * 2) / 2}pt` : undefined,
    ...extra,
  })
  const picture = async (canvas: HTMLCanvasElement, w: number, h: number, floating?: object) => {
    const { data, type } = await pack(canvas)
    return new ImageRun({ type, data, transformation: { width: Math.round(px(w)), height: Math.round(px(h)) }, ...(floating ? { floating: floating as never } : {}) })
  }
  const size = (s: Scene) => ({ width: twips(Math.min(s.w, s.h)), height: twips(Math.max(s.w, s.h)), orientation: s.w > s.h ? docx.PageOrientation.LANDSCAPE : docx.PageOrientation.PORTRAIT })

  /** Every paragraph sits in a text box exactly where it was, over a drawing of everything that is not words. */
  const placed = async (doc: Doc, p: number, s: Scene) => {
    const under = await drawWithout(doc, p, sharp(s, 220), s.lifted)
    const inside: (InstanceType<typeof ImageRun> | InstanceType<typeof TextRun>)[] = []
    if (!blank(under)) {
      inside.push(await picture(under, s.w, s.h, { horizontalPosition: { relative: HorizontalPositionRelativeFrom.PAGE, offset: 0 }, verticalPosition: { relative: VerticalPositionRelativeFrom.PAGE, offset: 0 }, behindDocument: true, allowOverlap: true, wrap: { type: TextWrappingType.NONE } }))
    }
    const emu = (pt: number) => Math.round(pt * 12700)
    for (const b of blocksOf(linesOf(s.runs))) {
      const id = ++boxed + 5000
      const runs = b.lines.map((line, n) =>
        line.runs.map((r, i) => {
          const extra = Math.round(spacing(line) * 20)
          return `<w:r><w:rPr><w:rFonts w:ascii="${xml(r.family)}" w:hAnsi="${xml(r.family)}" w:eastAsia="${xml(r.family)}" w:cs="${xml(r.family)}"/>${r.bold ? '<w:b/>' : ''}${r.italic ? '<w:i/>' : ''}<w:color w:val="${ink(r.color)}"/>${extra ? `<w:spacing w:val="${extra}"/>` : ''}${r.raise ? `<w:position w:val="${Math.round(r.raise * 2)}"/>` : ''}<w:sz w:val="${Math.max(2, Math.round(r.size * 2))}"/><w:szCs w:val="${Math.max(2, Math.round(r.size * 2))}"/></w:rPr>${n && !i ? '<w:br/>' : ''}<w:t xml:space="preserve">${xml(r.text)}</w:t></w:r>`.replace(/^.*$/s, (run) => (r.link ? `<w:fldSimple w:instr="${xml(` HYPERLINK "${r.link.replace(/"/g, '%22')}" `)}">${run}</w:fldSimple>` : run))
        }).join(''),
      ).join('')
      const side = b.align === 'justify' ? 'left' : b.align
      const indent = side === 'left' && b.lines.length > 1 ? b.lines[0].x - b.lines[1].x : 0
      const rest = side === 'left' ? Math.max(0, (b.lines[1]?.x ?? b.x) - b.x) : 0
      const body = `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="${twips(b.pitch)}" w:lineRule="exact"/>${rest > 1 || Math.abs(indent) > 1 ? `<w:ind w:left="${twips(rest)}" ${indent > 0 ? 'w:firstLine' : 'w:hanging'}="${twips(Math.abs(indent))}"/>` : ''}<w:jc w:val="${side}"/></w:pPr>${runs}</w:p>`
      // Room to spare, so a font of slightly different width never starts a new line.
      const more = b.w * 0.12 + 14
      const [bx, bw] = [side === 'center' ? b.x - more / 2 : side === 'right' ? b.x - more : b.x, b.w + more]
      const bh = b.h + b.pitch
      const holder = `<w:r xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><mc:AlternateContent><mc:Choice Requires="wps"><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="${id}" behindDoc="0" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>${emu(bx)}</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>${emu(b.y)}</wp:posOffset></wp:positionV><wp:extent cx="${emu(bw)}" cy="${emu(bh)}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="${id}" name="Text ${boxed}"/><wp:cNvGraphicFramePr/><a:graphic><a:graphicData uri="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"><wps:wsp><wps:cNvSpPr txBox="1"/><wps:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${emu(bw)}" cy="${emu(bh)}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln><a:noFill/></a:ln></wps:spPr><wps:txbx><w:txbxContent>${body}</w:txbxContent></wps:txbx><wps:bodyPr wrap="none" lIns="0" tIns="0" rIns="0" bIns="0" anchor="t"><a:noAutofit/></wps:bodyPr></wps:wsp></a:graphicData></a:graphic></wp:anchor></w:drawing></mc:Choice></mc:AlternateContent></w:r>`
      inside.push(ImportedXmlComponent.fromXmlString(holder) as never)
    }
    return [{ properties: { type: SectionType.NEXT_PAGE, page: { size: size(s), margin: { top: twips(18), bottom: twips(18), left: twips(18), right: twips(18), header: 0, footer: 0 } } }, children: [new Paragraph({ spacing: exact(1), children: inside })] as FileChild[] }]
  }

  /** Paragraphs, lists, columns, tables and pictures that flow on when you type. Null when only an exact copy does the page justice. */
  const flowing = async (doc: Doc, p: number, s: Scene, body: number) => {
    const paints = markRuns(s)
    const { grids, rest, loose } = gridsOf(paints, s.runs)
    const panels = rest.filter((q) => !q.stroke && !thin(q) && /^#/.test(q.color) && !/^#(fff|f[c-f]f[c-f]f[c-f])$/i.test(q.color))
    const holds = (box: Box) => loose.filter((r) => inside(box, r.x + r.w / 2, r.y - r.size * 0.3)).length
    const drawings = drawingsOf(rest.filter((q) => !(panels.includes(q) && holds(q) > 2)), s)
    const free = s.scan ? s.runs : loose.filter((r) => !drawings.some((d) => inside(d, r.x + r.w / 2, r.y - r.size * 0.3, 0)))
    const full = s.pictures.filter((b) => b.w > 8 && b.h > 8 && !drawings.some((d) => b.x >= d.x - 2 && b.y >= d.y - 2 && b.x + b.w <= d.x + d.w + 2 && b.y + b.h <= d.y + d.h + 2))
    const images = s.scan ? [] : full.filter((b, i) => !full.some((o, j) => i !== j && (o.w * o.h > b.w * b.h || (o.w * o.h === b.w * b.h && j < i)) && b.x > o.x - 1 && b.y > o.y - 1 && b.x + b.w < o.x + o.w + 1 && b.y + b.h < o.y + o.h + 1))
    const area = s.w * s.h
    const lost = loose.length - free.length
    const on = (box: Box) => free.filter((r) => inside(box, r.x + r.w / 2, r.y - r.size * 0.3, -2)).length
    if (!s.scan && (panels.some((q) => q.w * q.h > area * 0.45) || rest.some((q) => q.color === 'gradient') || images.some((q) => on(q) > 1) || lost > Math.max(30, s.runs.length * 0.35) || drawings.some((d) => d.w * d.h > area * 0.6))) return null

    const even = s.scan ? { grids: [], loose: linesOf(free) } : lined(linesOf(free), paints)
    grids.push(...even.grids)
    const blocks = blocksOf(even.loose)
    const boxes: Box[] = [...blocks, ...grids, ...images, ...drawings]
    const left = boxes.length ? Math.max(18, Math.min(...boxes.map((b) => b.x))) : 54
    const top = boxes.length ? Math.max(18, Math.min(...boxes.map((b) => b.y))) : 54
    const right = Math.max(18, Math.min(left * 1.2, s.w - Math.max(left + 72, ...boxes.map((b) => b.x + b.w))))
    const scale = sharp(s, 300)
    const clean = images.length ? await drawWithout(doc, p, scale, s.lifted) : null
    const whole = drawings.length ? await renderPage(doc, p, scale) : null

    const say = (b: Block, l: number, r: number, inCell = false): InstanceType<typeof Paragraph> => {
      const first = b.lines[0].runs.map((q) => q.text).join('')
      const mark = !inCell && bulletAt.exec(first)
      const wide = r - l
      // Lines that all end well short of the edge were ended by hand, as in an address.
      const widest = Math.max(...b.lines.map((q) => q.x + q.w))
      const end = r - widest > b.size * 6 && b.lines.length < 6 ? r : widest
      const words = b.lines.map((q) => q.runs.map((x) => x.text).join('').trim())
      // Where the next word would still have fitted, the line was ended on purpose.
      const stops = b.lines.map((q, n) => {
        const next = words[n + 1]
        if (next === undefined) return false
        if (/^(Courier New|Consolas)$/.test(b.lines[0].runs[0].family)) return true
        if (b.lines.length > 1 && words.every((w) => w.split(/\s+/).length < 3)) return true
        const each = q.w / Math.max(1, words[n].length)
        return b.align !== 'justify' && (q.x + q.w + (next.split(' ')[0].length + 1.5) * each < Math.min(end, r) - 2 || (b.w < b.size * 9 && b.w < wide * 0.75))
      })
      const plain = b.lines.flatMap((q, n) => q.runs.map((x, i) => ({ ...x, stop: n > 0 && !i && stops[n - 1], text: n && !i && !stops[n - 1] && !b.lines[n - 1].runs.at(-1)!.text.endsWith(' ') ? ` ${x.text}` : x.text })))
      // Words cut in two at the end of a line are whole again.
      plain.forEach((x, i) => {
        if (i && /[a-z]-$/.test(plain[i - 1].text) && /^ [a-z]/.test(x.text)) (plain[i - 1].text = plain[i - 1].text.slice(0, -1)), (x.text = x.text.slice(1))
      })
      let runs = plain
      if (mark) {
        let cut = mark[0].length
        runs = plain.map((x) => {
          const n = Math.min(cut, x.text.length)
          cut -= n
          return { ...x, text: x.text.slice(n) }
        }).filter((x) => x.text)
      }
      const short = words.join(' ').length < 160 && b.lines.length < 4
      const heading = !inCell && short && b.size > body * 1.15 ? (b.size > body * 1.9 ? HeadingLevel.HEADING_1 : b.size > body * 1.4 ? HeadingLevel.HEADING_2 : HeadingLevel.HEADING_3) : undefined
      const [before, behind] = [b.x - l, r - b.x - b.w]
      const how = b.align === 'left' && b.lines.length === 1 && !mark ? (Math.abs(before - behind) < 4 && before > (inCell ? 6 : 20) ? 'center' : behind < (inCell ? 9 : 4) && before > wide * (inCell ? 0.2 : 0.4) ? 'right' : 'left') : b.align
      const body0 = b.lines[1]?.x ?? b.x
      const shift = b.lines[0].x - body0
      const indent = how === 'center' || how === 'right' || mark || inCell ? undefined : { left: twips(Math.max(0, body0 - l)), firstLine: shift > 3 ? twips(shift) : undefined, hanging: shift < -3 ? twips(-shift) : undefined }
      const number = mark && /\d|[a-z]/i.test(mark[1])
      const height = font[plain[0].family]
      const panel = panels.findLast((q) => inside(q, b.x + 1, b.y + b.h / 2) && inside(q, b.x + b.w - 1, b.y + b.h / 2))
      const deep = mark ? b.lines[0].x - l : 0
      const text = mark ? Math.max(8, Math.min(40, (b.lines[1]?.x ?? b.lines[0].runs.find((x) => x.x > b.lines[0].x + 6)?.x ?? b.lines[0].x + 18) - b.lines[0].x)) : 0
      return new Paragraph({
        heading,
        keepNext: heading ? true : undefined,
        alignment: align[how],
        indent: mark ? { left: twips(deep + text), hanging: twips(text) } : indent,
        run: mark ? { font: runs[0]?.family, size: Math.max(2, Math.round((runs[0]?.size ?? 11) * 2)), color: ink(runs[0]?.color ?? '') } : undefined,
        numbering: mark && !number ? { reference: 'bullets', level: 0 } : undefined,
        shading: panel ? { type: ShadingType.CLEAR, fill: ink(panel.color) } : undefined,
        spacing: height || b.lines.length === 1 ? { before: 0, after: 0, line: Math.max(180, Math.round((b.pitch / b.size / (height ?? 1.2)) * 240)), lineRule: LineRuleType.AUTO } : exact(b.pitch),
        children: [...(number ? [new TextRun({ ...style(plain[0]), text: `${mark[1]}\t` })] : []), ...runs.map((x) => {
          const words = new TextRun({ ...style(x), text: x.text, break: x.stop ? 1 : undefined })
          return x.link ? new ExternalHyperlink({ link: x.link, children: [words] }) : words
        })],
      })
    }

    const parts: Part[] = blocks.map((b) => ({ x: b.x, y: b.y, w: b.w, h: b.h, make: async (l, r) => say(b, l, r) }))
    for (const g of grids) {
      const line = g.bare ? none : { style: BorderStyle.SINGLE, size: 4, color: ink(g.color) }
      parts.push({
        x: g.x, y: g.y, w: g.w, h: g.h,
        make: async (l) =>
          new Table({
            layout: TableLayoutType.FIXED,
            width: { size: twips(g.w), type: WidthType.DXA },
            indent: { size: twips(g.x - l), type: WidthType.DXA },
            columnWidths: g.xs.slice(1).map((x, i) => twips(x - g.xs[i])),
            rows: g.ys.slice(1).map(
              (y, row) =>
                new TableRow({
                  height: { value: twips(y - g.ys[row]), rule: docx.HeightRule.ATLEAST },
                  children: g.cells.filter((c) => c.row === row).map((c) => {
                    const inner = blocksOf(linesOf(c.runs)).sort((a, b) => a.y - b.y)
                    const [x0, x1] = [g.xs[c.col], g.xs[c.col + c.span]]
                    const pad = g.bare ? 0 : inner.length ? Math.max(0, Math.min(...inner.map((b) => b.x)) - x0) : 5
                    return new TableCell({
                      columnSpan: c.span > 1 ? c.span : undefined,
                      borders: { top: line, bottom: line, left: g.soft?.has(x0) ? none : line, right: g.soft?.has(x1) ? none : line },
                      shading: c.fill ? { type: ShadingType.CLEAR, fill: ink(c.fill) } : undefined,
                      margins: { left: twips(Math.min(pad, 12)), right: twips(g.bare ? 0 : 4), top: g.bare ? 0 : inner.length ? twips(Math.min(14, Math.max(0, inner[0].y - g.ys[row]))) : 0 },
                      children: inner.length ? inner.map((b) => say(b, x0, x1, true)) : [new Paragraph({ spacing: { before: 0, after: 0 } })],
                    })
                  }),
                }),
            ),
          }),
      })
    }
    const image = (b: Box, from: HTMLCanvasElement) =>
      parts.push({
        ...b,
        make: async (l, r) => {
          const k = Math.min(1, (r - l) / b.w)
          const middle = Math.abs(b.x - l - (r - b.x - b.w)) < 6
          return new Paragraph({ alignment: middle ? align.center : align.left, indent: middle ? undefined : { left: twips(Math.max(0, Math.min(b.x - l, r - l - b.w * k))) }, spacing: { before: 0, after: 0 }, children: [await picture(crop(from, scale, b), b.w * k, b.h * k)] })
        },
      })
    for (const b of images) image(b, clean!)
    for (const b of drawings) image(b, whole!)
    for (const q of rest) {
      if (!thin(q) || q.w < 40 || q.h > 3 || white(q.color) || drawings.some((d) => inside(d, q.x + q.w / 2, q.y))) continue
      const h = 2
      parts.push({ x: q.x, y: q.y - 1, w: q.w, h, make: async (l, r) => new Paragraph({ indent: { left: twips(Math.max(0, q.x - l)), right: twips(Math.max(0, r - q.x - q.w)) }, spacing: exact(h), border: { bottom: { style: BorderStyle.SINGLE, size: Math.max(2, Math.min(24, Math.round(Math.max(q.h, 0.25) * 8))), color: ink(q.color), space: 0 } }, children: [] }) })
    }

    /** One under the other, with the white space between them kept. */
    const stack = async (list: Part[], l: number, r: number, from: number, foot = false) => {
      const out: FileChild[] = []
      let last = from
      for (const [i, part] of list.entries()) {
        const gap = part.y - last
        // A little slack before what stands at the foot of the page keeps it from slipping onto the next.
        const space = foot && gap > 40 && i === list.length - 1 ? gap - 16 : gap
        if (space > 2.5 || (i && out.at(-1) instanceof Table)) out.push(new Paragraph({ spacing: exact(space) }))
        out.push(await part.make(l, r))
        last = Math.max(last, part.y + part.h)
      }
      return out
    }

    const page = { size: size(s), margin: { top: twips(top), bottom: twips(24), left: twips(left), right: twips(right), header: 0, footer: 0 } }
    const sections: { properties: object; children: FileChild[] }[] = []
    let children: FileChild[] = []
    const close = (column?: object) => {
      if (children.at(-1) instanceof Table || !children.length) children.push(new Paragraph({ spacing: exact(1) }))
      sections.push({ properties: { type: sections.length ? SectionType.CONTINUOUS : SectionType.NEXT_PAGE, page, column }, children })
      children = []
    }
    const [L, R] = [left, s.w - right]
    let last = top
    const bands = bandsOf(parts)
    for (const [n, g] of bands.entries()) {
      const space = g.y - last
      if (!g.cuts.length) children.push(...(await stack([...g.parts].sort((a, b) => a.y - b.y || a.x - b.x), L, R, last, n === bands.length - 1)))
      else if (tall(g)) {
        if (space > 2.5) children.push(new Paragraph({ spacing: exact(space) }))
        if (children.length) close()
        const cols = columnsOf(g)
        for (const [i, col] of cols.entries()) {
          const [l, r] = [i ? g.cuts[i - 1][1] : L, g.cuts[i]?.[0] ?? R]
          const made = await stack(col, l, r, g.y)
          if (i) children.push(new Paragraph({ spacing: exact(1), children: [new ColumnBreak()] }))
          children.push(...made)
        }
        close({ count: cols.length, equalWidth: false, children: cols.map((_, i) => new Column({ width: twips((g.cuts[i]?.[0] ?? R) - (i ? g.cuts[i - 1][1] : L)), space: g.cuts[i] ? twips(g.cuts[i][1] - g.cuts[i][0]) : 0 })) })
      } else {
        // Things side by side: a table without lines, one row for each band that shares the same strips.
        if (space > 2.5 || children.at(-1) instanceof Table) children.push(new Paragraph({ spacing: exact(space) }))
        const rows: Part[][] = []
        let end = -1
        for (const part of [...g.parts].sort((a, b) => a.y - b.y)) {
          if (!rows.length || part.y >= end - 1.5) rows.push([])
          rows.at(-1)!.push(part)
          end = Math.max(end, part.y + part.h)
        }
        const edges = [L, ...g.cuts.map(([a, b]) => (a + b * 2) / 3), R]
        const made: InstanceType<typeof TableRow>[] = []
        let from = g.y
        for (const row of rows) {
          const cells: InstanceType<typeof TableCell>[] = []
          const cols = columnsOf({ ...g, parts: row })
          for (const [i, col] of cols.entries()) {
            const inner = await stack(col, edges[i], edges[i + 1] - 1, from)
            if (!inner.length || inner.at(-1) instanceof Table) inner.push(new Paragraph({ spacing: exact(1) }))
            cells.push(new TableCell({ borders: open, margins: { left: 0, right: 0, top: 0, bottom: 0 }, children: inner as never }))
          }
          made.push(new TableRow({ children: cells, cantSplit: true }))
          from = Math.max(...row.map((q) => q.y + q.h))
        }
        children.push(new Table({ layout: TableLayoutType.FIXED, borders: { ...open, insideHorizontal: none, insideVertical: none }, width: { size: twips(R - L), type: WidthType.DXA }, indent: { size: 0, type: WidthType.DXA }, columnWidths: edges.slice(1).map((x, i) => twips(x - edges[i])), rows: made }))
      }
      last = g.end
    }
    // Pages with things side by side keep their looks better as an exact copy, unless easy editing was asked for.
    if (options.layout === 'auto' && !s.scan && bands.some((g) => g.cuts.length)) return null
    if (children.length || !sections.length) close()
    return sections
  }

  const outputs = await pages(items, progress, async () => {
    const sections: object[] = []
    let body = 0
    return {
      async page(doc, p) {
        const s = await readScene(doc, p)
        if (!body) {
          const weight = new Map<number, number>()
          for (const r of s.runs) weight.set(Math.round(r.size * 2) / 2, (weight.get(Math.round(r.size * 2) / 2) ?? 0) + r.text.length)
          body = [...weight].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0
        }
        if (!s.runs.length) empty++
        const flow = s.runs.length && (options.layout !== 'same' || s.scan) ? await flowing(doc, p, s, body || 11) : null
        sections.push(...(flow ?? (await placed(doc, p, s))))
      },
      async end(name) {
        const bullets = [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT }]
        const doc = new Document({ creator: 'ATA', title: name, numbering: { config: [{ reference: 'bullets', levels: bullets }] }, styles: { default: { heading1: { run: {} }, heading2: { run: {} }, heading3: { run: {} } } }, sections: sections as never })
        return { name: `${name}.docx`, blob: await Packer.toBlob(doc) }
      },
    }
  })
  return { outputs, note: scans(empty) }
}

export const pdfToPowerpoint: Engine = async ({ items }, progress) => {
  const { default: Pptx } = await import('pptxgenjs')
  let empty = 0
  const outputs = await pages(items, progress, async () => {
    const deck = new Pptx()
    let [W, H] = [0, 0]
    return {
      async page(doc, p) {
        const s = await readScene(doc, p)
        if (!W) {
          // The first page decides the slide size. Others are centred on it.
          ;[W, H] = [s.w, s.h]
          deck.defineLayout({ name: 'page', width: W / 72, height: H / 72 })
          deck.layout = 'page'
        }
        const k = Math.min(W / s.w, H / s.h)
        const [ox, oy] = [(W - s.w * k) / 2, (H - s.h * k) / 2]
        const place = (b: Box) => ({ x: (ox + b.x * k) / 72, y: (oy + b.y * k) / 72, w: (b.w * k) / 72, h: (b.h * k) / 72 })
        const slide = deck.addSlide()
        const lifted = s.scan ? new Set<number>() : s.lifted
        const under = await drawWithout(doc, p, sharp(s, 220), lifted)
        if (!blank(under)) {
          const { blob } = await pack(under)
          slide.addImage({ data: await dataUrl(blob), ...place({ x: 0, y: 0, w: s.w, h: s.h }) })
        }
        if (!s.runs.length) empty++
        if (s.scan) return
        for (const b of blocksOf(linesOf(s.runs))) {
          const spare = Math.max(6, b.w * 0.06)
          const left = b.align === 'center' ? b.x - spare : b.align === 'right' ? b.x - spare * 2 : b.x
          slide.addText(
            b.lines.flatMap((line, n) =>
              line.runs.map((r, i) => ({
                text: r.text,
                options: { fontFace: r.family, fontSize: Math.round((r.raise ? line.size : r.size) * k * 10) / 10, superscript: (r.raise ?? 0) > 0 || undefined, subscript: (r.raise ?? 0) < 0 || undefined, bold: r.bold, italic: r.italic, color: ink(r.color), charSpacing: Math.round(spacing(line) * k * 100) / 100 || undefined, breakLine: false, softBreakBefore: n > 0 && !i, hyperlink: r.link ? { url: r.link } : undefined },
              })),
            ),
            { ...place({ x: left, y: b.y, w: b.w + spare * 2, h: b.h }), margin: 0, valign: 'top', wrap: false, align: b.align === 'justify' ? 'left' : b.align, lineSpacing: Math.round(b.pitch * k * 10) / 10, fit: 'none' },
          )
        }
      },
      async end(name) {
        return { name: `${name}.pptx`, blob: (await deck.write({ outputType: 'blob' })) as Blob }
      },
    }
  })
  return { outputs, note: scans(empty) }
}

export const dataUrl = (blob: Blob) =>
  new Promise<string>((yes, no) => {
    const r = new FileReader()
    r.onload = () => yes(r.result as string)
    r.onerror = () => no(r.error)
    r.readAsDataURL(blob)
  })
