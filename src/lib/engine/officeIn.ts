import { PDFDocument } from '@cantoo/pdf-lib'
import type { Engine, Item, Options, Output } from '../../types'
import { stem } from '../format'
import { Writer, embedDataUrl, savePdf, toCanvas } from './core'
import { paper } from './images'
import { htmlToBlocks, setBlocks, type Block } from './layout'

/* Light ways to make a PDF, for browsers that cannot run the Office engine. They keep the content, not the looks. */

const pageSize = (o: Options): [number, number] => {
  const [w, h] = paper[String(o.size)]
  return o.orientation === 'landscape' ? [h, w] : [w, h]
}

const each =
  (read: (item: Item) => Promise<Block[]>, empty: string): Engine =>
  async ({ items, options }, progress) => {
    const outputs: Output[] = []
    for (const [i, item] of items.entries()) {
      progress(i / items.length, item.name)
      const blocks = await read(item)
      if (!blocks.length) throw new Error(`“${item.name}” ${empty}`)
      const doc = await PDFDocument.create()
      await setBlocks(doc, blocks, pageSize(options))
      doc.setTitle(stem(item.name))
      outputs.push(await savePdf(doc, `${stem(item.name)}.pdf`))
    }
    return { outputs }
  }

const word = each(async (item) => {
  const { default: mammoth } = await import('mammoth')
  const { value } = await mammoth.convertToHtml({ arrayBuffer: await item.file.arrayBuffer() }).catch(() => {
    throw new Error(`“${item.name}” is not a readable DOCX file. Older .doc files need to be saved as .docx first.`)
  })
  return htmlToBlocks(value)
}, 'has no text or images to convert.')

const html = each(async (item) => htmlToBlocks(await item.file.text()), 'has no readable text.')

const excel = each(async (item) => {
  const { default: readXlsx } = await import('read-excel-file/browser')
  const sheets = await readXlsx(item.file).catch(() => {
    throw new Error(`“${item.name}” is not a readable XLSX file.`)
  })
  const show = (v: unknown) => (v == null ? '' : v instanceof Date ? v.toISOString().slice(0, 10) : typeof v === 'number' ? String(Math.round(v * 1e10) / 1e10) : String(v))
  return sheets.flatMap(({ sheet, data }, i): Block[] => {
    if (!data.some((r) => r.some((c) => c != null))) return []
    return [
      ...(i ? [{ type: 'break' } as Block] : []),
      { type: 'text', runs: [{ text: sheet, bold: true }], size: 16, before: 0 },
      { type: 'table', rows: data.map((r, n) => r.map((c) => [{ text: show(c), bold: n === 0 }])) },
    ]
  })
}, 'has no filled cells.')

/* PowerPoint: text boxes and pictures at the positions stored in the file. */
const EMU = 12700
const tag = (el: Element | Document, name: string) => [...el.getElementsByTagName(name)]
const xml = (text: string) => new DOMParser().parseFromString(text, 'application/xml')

const powerpoint: Engine = async ({ items }, progress) => {
  const { default: JSZip } = await import('jszip')
  const outputs: Output[] = []
  for (const [n, item] of items.entries()) {
    const zip = await JSZip.loadAsync(await item.file.arrayBuffer()).catch(() => null)
    const main = await zip?.file('ppt/presentation.xml')?.async('text')
    if (!zip || !main) throw new Error(`“${item.name}” is not a readable PPTX file. Older .ppt files need to be saved as .pptx first.`)

    const rels = async (part: string) => {
      const text = await zip.file(part.replace(/([^/]+)$/, '_rels/$1.rels'))?.async('text')
      const base = new URL(part, 'z:///')
      return new Map((text ? tag(xml(text), 'Relationship') : []).map((r) => [r.getAttribute('Id')!, { type: r.getAttribute('Type')!, path: decodeURIComponent(new URL(r.getAttribute('Target')!, base).pathname).replace(/^\//, '') }]))
    }
    const deck = xml(main)
    const size = tag(deck, 'p:sldSz')[0]
    const W = Number(size?.getAttribute('cx') ?? 12192000) / EMU
    const H = Number(size?.getAttribute('cy') ?? 6858000) / EMU
    const deckRels = await rels('ppt/presentation.xml')
    const slides = tag(deck, 'p:sldId').map((s) => deckRels.get(s.getAttribute('r:id')!)?.path).filter((p): p is string => !!p)

    const doc = await PDFDocument.create()
    const writer = await Writer.for(doc)
    const frame = (shape: Element) => {
      const x = tag(shape, 'a:xfrm')[0] ?? tag(shape, 'p:xfrm')[0]
      const off = x && tag(x, 'a:off')[0]
      const ext = x && tag(x, 'a:ext')[0]
      if (!off || !ext) return null
      const v = (e: Element, a: string) => Number(e.getAttribute(a)) / EMU
      return { x: v(off, 'x'), y: v(off, 'y'), w: v(ext, 'cx'), h: v(ext, 'cy') }
    }

    for (const [i, path] of slides.entries()) {
      progress((n + i / slides.length) / items.length, `Slide ${i + 1} of ${slides.length}`)
      const slide = xml((await zip.file(path)?.async('text')) ?? '<p/>')
      const links = await rels(path)
      const layoutPath = [...links.values()].find((r) => r.type.endsWith('/slideLayout'))?.path
      const layout = layoutPath ? xml((await zip.file(layoutPath)?.async('text')) ?? '<p/>') : null
      const inherited = (shape: Element) => {
        const ph = tag(shape, 'p:ph')[0]
        if (!ph || !layout) return null
        const match = tag(layout, 'p:sp').find((s) => {
          const other = tag(s, 'p:ph')[0]
          return other && (ph.getAttribute('idx') ? other.getAttribute('idx') === ph.getAttribute('idx') : (other.getAttribute('type') ?? 'body') === (ph.getAttribute('type') ?? 'body'))
        })
        return match ? frame(match) : null
      }
      const page = doc.addPage([W, H])
      for (const pic of tag(slide, 'p:pic')) {
        const at = frame(pic)
        const file = links.get(tag(pic, 'a:blip')[0]?.getAttribute('r:embed') ?? '')?.path
        const blob = file && at && (await zip.file(file)?.async('blob'))
        if (!blob || !at) continue
        try {
          const canvas = await toCanvas(blob, 0, 2400)
          page.drawImage(await embedDataUrl(doc, canvas.toDataURL('image/png')), { x: at.x, y: H - at.y - at.h, width: at.w, height: at.h })
        } catch {
          // Vector formats such as EMF cannot be read by browsers.
        }
      }
      for (const shape of tag(slide, 'p:sp')) {
        const kind = tag(shape, 'p:ph')[0]?.getAttribute('type') ?? ''
        const title = /title/i.test(kind)
        const at = frame(shape) ?? inherited(shape) ?? (title ? { x: W * 0.07, y: H * 0.08, w: W * 0.86, h: H * 0.18 } : { x: W * 0.07, y: H * 0.3, w: W * 0.86, h: H * 0.6 })
        let y = at.y + 4
        for (const p of tag(shape, 'a:p')) {
          const runs = tag(p, 'a:r')
          const text = runs.map((r) => tag(r, 'a:t')[0]?.textContent ?? '').join('')
          const props = runs[0] && tag(runs[0], 'a:rPr')[0]
          const pt = Number(props?.getAttribute('sz') ?? (title ? 4000 : 2000)) / 100
          const style = { size: pt, bold: props?.getAttribute('b') === '1' || title, color: '#15173a' }
          const align = tag(p, 'a:pPr')[0]?.getAttribute('algn')
          let line = ''
          const put = async () => {
            const w = writer.width(line.trimEnd(), style)
            const x = align === 'ctr' ? at.x + (at.w - w) / 2 : align === 'r' ? at.x + at.w - w : at.x + 6
            await writer.draw(page, line.trimEnd(), x, H - y - pt, style)
            y += pt * 1.2
            line = ''
          }
          for (const word of text.split(/(?<=\s)/)) {
            if (line && writer.width((line + word).trimEnd(), style) > at.w - 12) await put()
            line += word
          }
          await put()
        }
      }
    }
    if (!doc.getPageCount()) throw new Error(`“${item.name}” has no slides.`)
    outputs.push(await savePdf(doc, `${stem(item.name)}.pdf`))
  }
  return { outputs }
}

export const light = { word, html, excel, powerpoint }

/** The tools use the same converter as the Convert screen. It falls back to the light ways by itself. */
export const toPdf: Engine = async ({ items, options }, progress) => {
  const [{ convertAll }, { identify }] = await Promise.all([import('../convert'), import('../convert/identify')])
  const sources = await Promise.all(items.map(async (i) => ({ file: i.file, from: (await identify(i.file)) ?? 'txt' })))
  return convertAll(sources, 'pdf', options, progress)
}
