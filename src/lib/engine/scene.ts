import { OPS, Util, type PDFPageProxy } from 'pdfjs-dist'
import { symbols, wordsUnder, type Doc } from '../pdfjs'

/* Reads a page as things placed on paper: words with their font, size and colour, pictures, lines and fills. */
export interface Face {
  family: string
  bold: boolean
  italic: boolean
}
export interface Run extends Face {
  text: string
  x: number
  /** Baseline, from the top of the page. */
  y: number
  w: number
  size: number
  /** Width without any extra letter or word spacing. */
  natural: number
  color: string
  underline?: boolean
  strike?: boolean
  back?: string
  /** The web address that opens on a click. */
  link?: string
  /** Points above (or below) the line, for raised and lowered figures. */
  raise?: number
}
export interface Box {
  x: number
  y: number
  w: number
  h: number
}
export interface Paint extends Box {
  color: string
  stroke: boolean
}
export interface Scene {
  w: number
  h: number
  runs: Run[]
  pictures: Box[]
  paints: Paint[]
  /** Words that stay in the drawing: turned, patterned or made of shapes. */
  drawnText: boolean
  /** Most words are invisible, as in a scan that went through OCR. */
  scan: boolean
  /** Which text steps were taken out as words, by count. */
  lifted: Set<number>
}

const swaps: [RegExp, string][] = [
  [/^arialnarrow/i, 'Arial Narrow'],
  [/^(arial|helvetica|liberationsans|nimbussan|arimo|freesans|albany)/i, 'Arial'],
  [/^(timesnewroman|times|liberationserif|nimbusrom|tinos|freeserif|thorndale|stix|texgyretermes)/i, 'Times New Roman'],
  [/^(couriernew|courier|liberationmono|nimbusmon|cousine|freemono|cumberland|cmtt)/i, 'Courier New'],
  [/^(urwpalladio|texgyrepagella|palatino)/i, 'Palatino Linotype'],
  [/^(centuryschl|newcentury|centuryschoolbook)/i, 'Century Schoolbook'],
  [/^(urwgothic|avantgarde)/i, 'Century Gothic'],
  [/^(urwbookman|bookman)/i, 'Bookman Old Style'],
  [/^(garamond|ebgaramond)/i, 'Garamond'],
  [/^segoeui/i, 'Segoe UI'],
  [/^carlito/i, 'Calibri'],
  [/^caladea/i, 'Cambria'],
  [/^(cmr|cmbx|cmti|cmsl|cmmi|cmcsc|cmsy|sfrm|sfbx|sfti|lmroman)/i, 'Cambria'],
  [/^dejavusansmono/i, 'Consolas'],
  [/^dejavusans/i, 'Verdana'],
  [/^dejavuserif/i, 'Georgia'],
]

/** "ABCDEF+OpenSans-SemiBoldItalic" is Open Sans, bold, italic. */
export function faceOf(raw = '', font: { bold?: boolean; black?: boolean; italic?: boolean; isMonospace?: boolean; isSerifFont?: boolean } = {}): Face {
  const name = raw.replace(/^[A-Z]{6}\+/, '')
  const bold = !!(font.bold || font.black) || /bold|black|heavy|semibold|demi|cmbx|sfbx|-medi(ital)?$|-bd|^helveticaneue.*-medium/i.test(name)
  const italic = !!font.italic || /ital|oblique|cmti|cmmi|sfti|slant/i.test(name)
  const stem = name
    .replace(/[-,_ ]?(regular|roman|book|medium|semibold|demibold|demi|extrabold|ultrabold|bold|black|heavy|thin|extralight|ultralight|light|italic|oblique|it|bd)+$/gi, '')
    .replace(/[-,](regular|roman|book|medium|semi|demi|extra|ultra|bold|black|heavy|thin|light|italic|oblique|condensed|narrow)*$/gi, '')
    .replace(/(PS)?MT$|PS$/, '')
  const swap = swaps.find(([test]) => test.test(stem.replace(/[\s-]/g, '')))
  const generic = font.isMonospace ? 'Courier New' : font.isSerifFont ? 'Times New Roman' : 'Arial'
  const family = swap ? swap[1] : !stem || /^(g_d|f\d|tt\d|cidfont|font|t3)/i.test(stem) || stem.length < 3 ? generic : stem.replace(/[-_]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim()
  return { family, bold, italic }
}

type Glyph = { unicode: string; width: number; isSpace?: boolean } | number
interface State {
  ctm: number[]
  color: string
  stroke: string
  pattern: boolean
  alpha: number
  font: { name?: string; fontMatrix?: number[]; isType3Font?: boolean; vertical?: boolean; bold?: boolean; black?: boolean; italic?: boolean; isMonospace?: boolean; isSerifFont?: boolean }
  size: number
  charSpace: number
  wordSpace: number
  scale: number
  rise: number
  mode: number
}
const white = /^#(fff|f[c-f]f[c-f]f[c-f])$/i
const rtl = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/

export async function readScene(doc: Doc, index: number): Promise<Scene> {
  const page: PDFPageProxy = await doc.getPage(index + 1)
  const view = page.getViewport({ scale: 1 })
  const { fnArray, argsArray } = await page.getOperatorList()
  const scene: Scene = { w: view.width, h: view.height, runs: [], pictures: [], paints: [], drawnText: false, scan: false, lifted: new Set() }
  let s: State = { ctm: view.transform, color: '#000000', stroke: '#000000', pattern: false, alpha: 1, font: {}, size: 1, charSpace: 0, wordSpace: 0, scale: 1, rise: 0, mode: 0 }
  // Fonts arrive on their own; wait for each before reading its name.
  const wanted = new Set<string>()
  fnArray.forEach((fn, i) => {
    if (fn === OPS.setFont) wanted.add(argsArray[i][0])
    if (fn === OPS.setGState) for (const [key, v] of argsArray[i][0]) if (key === 'Font') wanted.add(v[0])
  })
  const fonts = new Map<string, State['font']>()
  await Promise.all([...wanted].map((name) => Promise.race([new Promise<void>((done) => page.commonObjs.get(name, (f: State['font']) => (fonts.set(name, f), done()))), new Promise<void>((done) => setTimeout(done, 5000))])))
  const stack: State[] = []
  let tm = [1, 0, 0, 1, 0, 0]
  let [x, y, lineX, lineY, lead] = [0, 0, 0, 0, 0]
  let nth = -1
  const said = new Map<State['font'], { odd: number; all: number }>()
  const owner = new Map<Run, { font: State['font']; nth: number }>()
  let hidden = 0
  let shown = 0

  const boxOf = (m: number[], corners: ArrayLike<number>): Box => {
    const [x0, y0, x1, y1] = Array.from(corners)
    const xs: number[] = []
    const ys: number[] = []
    for (const [px, py] of [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]) {
      xs.push(m[0] * px + m[2] * py + m[4])
      ys.push(m[1] * px + m[3] * py + m[5])
    }
    const [l, t] = [Math.max(0, Math.min(...xs)), Math.max(0, Math.min(...ys))]
    return { x: l, y: t, w: Math.min(scene.w, Math.max(...xs)) - l, h: Math.min(scene.h, Math.max(...ys)) - t }
  }

  const show = (glyphs: Glyph[]) => {
    nth++
    const { font, size } = s
    const unit = font.fontMatrix?.[0] ?? 0.001
    const m = Util.transform(s.ctm, tm)
    const at = (dx: number): [number, number] => [m[0] * (x + dx * s.scale) + m[2] * (y + s.rise) + m[4], m[1] * (x + dx * s.scale) + m[3] * (y + s.rise) + m[5]]
    const real = Math.hypot(m[2], m[3]) * Math.abs(size)
    const flat = Math.abs(m[1]) < Math.abs(m[0]) * 0.02 && m[0] > 0 && m[3] < 0
    const lift = flat && !font.isType3Font && !font.vertical && !s.pattern && s.mode % 4 !== 1 && s.alpha > 0.3 && real > 1
    const made: Run[] = []
    let dx = 0
    let start = 0
    let bare = 0
    let text = ''
    const face = faceOf(font.name, font)
    const flush = () => {
      if (text.trim()) {
        const [x0, y0] = at(start)
        const words = rtl.test(text) ? [...text].reverse().join('').replace(/[\d.,:/-]*\d[\d.,:/-]*/g, (n) => [...n].reverse().join('')) : text
        const w = at(dx)[0] - x0
        made.push({ ...face, text: words, x: x0, y: y0, w, natural: dx > start ? (w * bare) / (dx - start) : w, size: real, color: s.color })
      }
      text = ''
      bare = 0
    }
    for (const g of glyphs) {
      if (typeof g === 'number') {
        // Tables and columns are often one string with large jumps in it.
        if (Math.abs(g) > 400) {
          flush()
          dx -= (g * size) / 1000
          start = dx
        } else {
          if (g < -170 && text && !text.endsWith(' ')) (text += ' '), (bare += size * 0.25)
          dx -= (g * size) / 1000
        }
        continue
      }
      if (!text) start = dx
      if (g.unicode.trim() || text) {
        text += symbols[g.unicode] ?? g.unicode.replace(/[\0-\x1f\x7f]/g, '').replace(/[\ufb00-\ufb06]/g, (c) => c.normalize('NFKC'))
        bare += g.width * size * unit
      }
      dx += g.width * size * unit + (g.isSpace ? s.wordSpace : 0) + s.charSpace
    }
    const all = text
    flush()
    x += dx * s.scale
    if (s.mode === 3 || s.mode === 7) hidden += all.length
    else shown += all.length
    const count = said.get(font) ?? { odd: 0, all: 0 }
    for (const c of all.replace(/\s/g, '')) {
      count.all++
      if (/[!-/:-@[-`{-~\u0080-\u00bf\ue000-\uf8ff\ufffd]/.test(c)) count.odd++
    }
    said.set(font, count)
    if (lift) {
      scene.lifted.add(nth)
      for (const r of made) if (r.x < scene.w && r.x + r.w > 0 && r.y > 0 && r.y - r.size < scene.h) scene.runs.push(r), owner.set(r, { font, nth })
    } else if (made.length && s.mode % 4 !== 3) {
      scene.drawnText = true
      const [x0, y0] = at(-dx)
      const [x1, y1] = at(0)
      const [l, t] = [Math.min(x0, x1) - real * 0.7, Math.min(y0, y1) - real * 0.7]
      scene.paints.push({ x: l, y: t, w: Math.max(x0, x1) + real * 0.7 - l, h: Math.max(y0, y1) + real * 0.7 - t, color: 'text', stroke: false })
    }
  }

  for (let i = 0; i < fnArray.length; i++) {
    const a = argsArray[i] as never as [never, never, never, never]
    switch (fnArray[i]) {
      case OPS.save:
        stack.push({ ...s })
        break
      case OPS.restore:
        s = stack.pop() ?? s
        break
      case OPS.transform:
        s.ctm = Util.transform(s.ctm, a as never as number[])
        break
      case OPS.paintFormXObjectBegin:
        stack.push({ ...s })
        if (a[0]) s.ctm = Util.transform(s.ctm, a[0])
        break
      case OPS.paintFormXObjectEnd:
      case OPS.endAnnotation:
        s = stack.pop() ?? s
        break
      case OPS.beginAnnotation: {
        stack.push({ ...s })
        const [, rect, transform, matrix] = a as never as [string, number[], number[], number[]]
        s.ctm = Util.transform(Util.transform(s.ctm, transform ?? [1, 0, 0, 1, rect?.[0] ?? 0, rect?.[1] ?? 0]), matrix ?? [1, 0, 0, 1, 0, 0])
        break
      }
      case OPS.setGState:
        for (const [key, v] of a[0] as [string, unknown][]) {
          if (key === 'ca') s.alpha = Number(v)
          if (key === 'Font') {
            const [name, size] = v as [string, number]
            s.font = fonts.get(name) ?? {}
            s.size = size
          }
        }
        break
      case OPS.setFillRGBColor:
        s.color = String(a[0])
        s.pattern = false
        break
      case OPS.setStrokeRGBColor:
        s.stroke = String(a[0])
        break
      case OPS.setFillColorN:
      case OPS.setFillTransparent:
        s.pattern = true
        break
      case OPS.beginText:
        tm = [1, 0, 0, 1, 0, 0]
        x = y = lineX = lineY = 0
        break
      case OPS.setFont:
        s.font = fonts.get(a[0]) ?? {}
        s.size = Number(a[1])
        break
      case OPS.setCharSpacing:
        s.charSpace = Number(a[0])
        break
      case OPS.setWordSpacing:
        s.wordSpace = Number(a[0])
        break
      case OPS.setHScale:
        s.scale = Number(a[0]) / 100
        break
      case OPS.setLeading:
        lead = -Number(a[0])
        break
      case OPS.setTextRise:
        s.rise = Number(a[0])
        break
      case OPS.setTextRenderingMode:
        s.mode = Number(a[0])
        break
      case OPS.setTextMatrix:
        tm = Array.from((a[0] as never as { length?: number }).length ? (a[0] as never as number[]) : (a as never as number[]))
        x = y = lineX = lineY = 0
        break
      case OPS.setLeadingMoveText:
        lead = Number(a[1])
        x = lineX += Number(a[0])
        y = lineY += Number(a[1])
        break
      case OPS.moveText:
        x = lineX += Number(a[0])
        y = lineY += Number(a[1])
        break
      case OPS.nextLine:
        x = lineX
        y = lineY += lead
        break
      case OPS.showText:
      case OPS.showSpacedText:
        show(a[0] as never as Glyph[])
        break
      case OPS.paintImageXObject:
      case OPS.paintInlineImageXObject:
      case OPS.paintImageMaskXObject:
      case OPS.paintSolidColorImageMask:
        scene.pictures.push(boxOf(s.ctm, [0, 0, 1, 1]))
        break
      case OPS.paintImageXObjectRepeat:
      case OPS.paintImageMaskXObjectRepeat:
      case OPS.paintImageMaskXObjectGroup:
      case OPS.paintInlineImageXObjectGroup:
        scene.drawnText = true
        break
      case OPS.shadingFill:
        scene.paints.push({ x: 0, y: 0, w: scene.w, h: scene.h, color: 'gradient', stroke: false })
        break
      case OPS.constructPath: {
        const [op, , bounds] = a as never as [number, unknown, ArrayLike<number> | null]
        if (op === OPS.endPath || op === OPS.clip || op === OPS.eoClip || !bounds) break
        const stroke = op === OPS.stroke || op === OPS.closeStroke
        const box = boxOf(s.ctm, bounds)
        if (box.w >= 0 && box.h >= 0 && s.alpha > 0.02) scene.paints.push({ ...box, color: stroke ? s.stroke : s.pattern ? 'pattern' : s.color, stroke })
        break
      }
    }
  }
  // Some files carry no key to their letters, and give signs where the page shows words. Those stay drawn.
  scene.runs = scene.runs.filter((r) => {
    const { font, nth } = owner.get(r)!
    const { odd, all } = said.get(font)!
    if (all < 8 || odd / all < 0.6 || /symbol|dingbat|cmsy|cmex|math/i.test(font.name ?? '')) return true
    scene.lifted.delete(nth)
    scene.drawnText = true
    scene.paints.push({ x: r.x, y: r.y - r.size * 0.8, w: r.w, h: r.size, color: 'text', stroke: false })
    return false
  })
  scene.scan = hidden > shown * 4
  await addLinks(page, view, scene)
  return scene
}

/** Gives each run the address of the link drawn over it. A run that is only partly covered is cut at the nearest space. */
async function addLinks(page: PDFPageProxy, view: ReturnType<PDFPageProxy['getViewport']>, scene: Scene) {
  for (const a of await page.getAnnotations()) {
    if (a.subtype !== 'Link' || !a.url) continue
    const r = [...view.convertToViewportPoint(a.rect[0], a.rect[1]), ...view.convertToViewportPoint(a.rect[2], a.rect[3])]
    const [x0, x1, y0, y1] = [Math.min(r[0], r[2]), Math.max(r[0], r[2]), Math.min(r[1], r[3]), Math.max(r[1], r[3])]
    scene.runs = scene.runs.flatMap((run) => {
      const middle = run.y - run.size * 0.3
      if (run.link || middle < y0 || middle > y1 || Math.min(x1, run.x + run.w) - Math.max(x0, run.x) < run.size * 0.4) return [run]
      const [from, to] = wordsUnder(run.text, (x0 - run.x) / run.w, (x1 - run.x) / run.w)
      if (to <= from) return [run]
      const piece = (i: number, j: number, link?: string): Run => ({ ...run, text: run.text.slice(i, j), x: run.x + (run.w * i) / run.text.length, w: (run.w * (j - i)) / run.text.length, natural: (run.natural * (j - i)) / run.text.length, link })
      return [piece(0, from), piece(from, to, a.url as string), piece(to, run.text.length)].filter((q) => q.text)
    })
  }
}

const words = new Set<number>([OPS.showText, OPS.showSpacedText, OPS.nextLineShowText, OPS.nextLineSetSpacingShowText])

/** Draws the page without the words that were lifted out of it. `scale` 1 is 72 dpi. */
export async function drawWithout(doc: Doc, index: number, scale: number, lifted: Set<number>): Promise<HTMLCanvasElement> {
  const page = await doc.getPage(index + 1)
  const viewport = page.getViewport({ scale })
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(viewport.width)
  canvas.height = Math.round(viewport.height)
  let seen = 0
  let count = -1
  const order = new Map<number, number>()
  const operationsFilter = (i: number, list?: { fnArray: number[] }) => {
    if (!list || !words.has(list.fnArray[i])) return true
    for (; seen <= i; seen++) if (words.has(list.fnArray[seen])) order.set(seen, ++count)
    return !lifted.has(order.get(i)!)
  }
  await page.render({ canvas, viewport, operationsFilter: operationsFilter as never }).promise
  return canvas
}

/** The scale that shows the page's pictures sharply, within what a browser can hold. */
export const sharp = (s: { w: number; h: number }, dpi: number) => Math.min(dpi / 72, Math.sqrt(16_000_000 / (s.w * s.h)))

/** One line of words with no wide gap in it. */
export interface Line extends Box {
  runs: Run[]
  base: number
  size: number
}
export interface Block extends Box {
  lines: Line[]
  size: number
  /** Distance from one baseline to the next. */
  pitch: number
  align: 'left' | 'center' | 'right' | 'justify'
}

/** Extra room between letters, so a stretched or squeezed line keeps its length. In points. */
export function spacing(line: Line) {
  const letters = line.runs.reduce((n, r) => n + r.text.length, 0)
  const extra = line.w - line.runs.reduce((n, r) => n + (r.family === 'Courier New' ? r.text.length * r.size * 0.6 : r.natural), 0)
  return letters < 4 || Math.abs(extra / letters) > line.size * 0.3 ? 0 : extra / letters
}

const near = (a: Run, b: Run) => a.family === b.family && a.bold === b.bold && a.italic === b.italic && a.color === b.color && Math.abs(a.size - b.size) < 0.3 && Math.abs(a.y - b.y) < 0.6 && a.underline === b.underline && a.strike === b.strike && a.back === b.back && a.link === b.link

export function linesOf(runs: Run[]): Line[] {
  const rows: Run[][] = []
  for (const r of [...runs].sort((a, b) => a.y - b.y || a.x - b.x)) {
    // Raised and lowered figures join the line they belong to.
    const row = rows.findLast((o) => {
      const off = Math.abs(o[0].y - r.y)
      if (off < Math.max(o[0].size, r.size) * 0.32) return true
      return o.some((q) => {
        const [small, big] = q.size < r.size ? [q, r] : [r, q]
        return small.size < big.size * 0.88 && small.text.trim().length < 5 && Math.abs(q.y - r.y) < big.size * 0.55 && r.x < q.x + q.w + big.size * 0.4 && r.x + r.w > q.x - big.size * 0.4
      })
    })
    if (row) row.push(r)
    else rows.push([r])
  }
  const out: Line[] = []
  for (const row of rows) {
    row.sort((a, b) => a.x - b.x)
    let line: Run[] = []
    const close = () => {
      if (!line.length) return
      const x = line[0].x
      const big = line.reduce((a, b) => (b.text.length * b.size > a.text.length * a.size ? b : a))
      const end = Math.max(...line.map((r) => r.x + r.w))
      if (line.length > 1 && /^[●•·∙⚫⬤]\s*$/.test(line[0].text)) Object.assign(line[0], { text: line[0].text.replace(/\S/, '•'), size: big.size, family: line[1].family, bold: false, natural: big.size * 0.5 })
      for (const r of line) {
        if (r.size < big.size * 0.88 && Math.abs(big.y - r.y) > big.size * 0.08) r.raise = big.y - r.y
        // Older typesetting puts an accent and its letter side by side.
        r.text = r.text.replace(/([\u00a8\u00b4\u02c6\u02dc\u02c7\u02da])([A-Za-z\u0131])/g, (_, a: string, c: string) => (c === '\u0131' ? 'i' : c) + { '\u00a8': '\u0308', '\u00b4': '\u0301', '\u02c6': '\u0302', '\u02dc': '\u0303', '\u02c7': '\u030c', '\u02da': '\u030a' }[a]).normalize('NFC')
      }
      out.push({ runs: line, x, y: big.y - big.size * 0.8, w: end - x, h: big.size, base: big.y, size: big.size })
      line = []
    }
    for (const r of row) {
      const last = line.at(-1)
      const gap = last ? r.x - (last.x + last.w) : 0
      // Some files draw letters twice, a hair apart, to look bold.
      if (last && last.text === r.text && Math.abs(last.x - r.x) < 1) continue
      if (last && gap > Math.max(last.size, r.size) * (r.family === 'Courier New' && last.family === r.family ? 4 : 1.3)) close()
      const joined = line.at(-1)
      if (!joined) line.push({ ...r })
      else {
        const em = /^[●•·▪◦□✓➢]\s*$/.test(joined.text) ? r.size : Math.min(joined.size, r.size)
        // In typewriter fonts every letter is equally wide, so the gap says exactly how many spaces there were.
        const even = r.family === joined.family && /^(Courier New|Consolas)$/.test(r.family)
        const long = r.text.length > joined.text.length ? r : joined
        const pitch = even ? (long.text.length > 2 ? long.w / long.text.length : em * 0.55) : em * 0.25
        const space = gap > em * 0.14 && !joined.text.endsWith(' ') && !r.text.startsWith(' ') ? ' '.repeat(even ? Math.max(1, Math.round(gap / pitch)) : gap > em * 0.75 ? Math.round(gap / pitch) : 1) : ''
        const blank = space.length * em * (even ? 0.6 : 0.24)
        if (near(joined, r)) {
          joined.text += space + r.text
          joined.w = r.x + r.w - joined.x
          joined.natural += r.natural + blank
        } else line.push({ ...r, text: space + r.text, x: joined.x + joined.w, w: r.x + r.w - joined.x - joined.w, natural: r.natural + blank })
      }
    }
    close()
  }
  return out.sort((a, b) => a.base - b.base || a.x - b.x)
}

export const bulletAt = /^\s*([•◦▪‣●○■□➢✓–·\uf0b7\uf0a7]|\d{1,3}[.)]|[a-zA-Z][.)])\s+(?=\S)/

/** Gathers lines into paragraphs: one below the other, evenly spaced, in the same size. */
export function blocksOf(lines: Line[]): Block[] {
  const open: Line[][] = []
  for (const line of lines) {
    const text = line.runs.map((r) => r.text).join('')
    const mine = open.findLast((b) => {
      const last = b.at(-1)!
      const pitch = line.base - last.base
      const first = b.length > 1 ? b[1].base - b[0].base : 0
      const overlap = Math.min(last.x + last.w, line.x + line.w) - Math.max(last.x, line.x)
      if (pitch <= last.size * 0.5 || pitch > last.size * 1.75 || Math.abs(line.size - last.size) > 0.6 || overlap < Math.min(last.w, line.w) * 0.5) return false
      if (first && Math.abs(pitch - first) > last.size * 0.22) return false
      if (bulletAt.test(text)) return false
      const bold = (l: Line) => l.runs.every((r) => r.bold)
      if (bold(last) !== bold(line) || last.runs[0].family !== line.runs[0].family || (last.runs[0].color !== line.runs[0].color && last.runs.length === 1 && line.runs.length === 1)) return false
      const aligned = Math.abs(last.x - line.x) < last.size * 0.6 || Math.abs(last.x + last.w / 2 - line.x - line.w / 2) < 2 || Math.abs(last.x + last.w - line.x - line.w) < 2
      const hang = b.length === 1 && bulletAt.test(b[0].runs.map((r) => r.text).join('')) && line.x - last.x > 0 && line.x - last.x < last.size * 3
      const indent = b.length === 1 && last.x - line.x > 0 && last.x - line.x < last.size * 4
      return aligned || hang || indent
    })
    // A short line that ends a sentence usually ends its paragraph.
    const wide = mine && Math.max(...mine.map((l) => l.x + l.w))
    const last = mine?.at(-1)
    if (mine && last && wide && mine.length > 1 && last.x + last.w < wide - last.size * 5 && /[.!?:]\s*$/.test(last.runs.at(-1)!.text) && Math.abs(line.x - mine[0].x) < 3) open.push([line])
    else if (mine) mine.push(line)
    else open.push([line])
  }
  return open.map((ls) => {
    const x = Math.min(...ls.map((l) => l.x))
    const end = Math.max(...ls.map((l) => l.x + l.w))
    const size = ls[0].size
    const pitch = ls.length > 1 ? (ls.at(-1)!.base - ls[0].base) / (ls.length - 1) : size * 1.22
    const lefts = ls.every((l) => Math.abs(l.x - ls.at(-1)!.x) < 2)
    const rights = ls.slice(0, -1).every((l) => Math.abs(l.x + l.w - end) < 2.5)
    const middles = ls.every((l) => Math.abs(l.x + l.w / 2 - (x + end) / 2) < 2)
    const step = ls[0].x - (ls[1]?.x ?? 0)
    const indented = ls.length > 1 && step > 2 && step < size * 4 && ls.slice(2).every((l) => Math.abs(l.x - ls[1].x) < 2)
    const align = ls.length === 1 ? 'left' : ls.length > 2 && rights && lefts ? 'justify' : lefts ? 'left' : indented ? (ls.length > 2 && rights ? 'justify' : 'left') : middles ? 'center' : ls.every((l) => Math.abs(l.x + l.w - end) < 2) ? 'right' : ls.length > 2 && rights ? 'justify' : 'left'
    return { lines: ls, x, y: ls[0].base - pitch * 0.8, w: end - x, h: pitch * ls.length, size, pitch, align }
  })
}

export const thin = (p: Paint) => Math.min(p.w, p.h) < 2.6
export const inside = (b: Box, x: number, y: number, by = 1) => x >= b.x - by && x <= b.x + b.w + by && y >= b.y - by && y <= b.y + b.h + by

/** Turns lines under words into underlining, and fills behind words into marking. Returns the paints left over. */
export function markRuns(scene: Scene): Paint[] {
  const used = new Set<Paint>()
  const page = scene.w * scene.h
  for (const p of scene.paints) {
    if (thin(p) && p.w > p.h) {
      const mid = p.y + p.h / 2
      const over = scene.runs.filter((r) => Math.min(r.x + r.w, p.x + p.w) - Math.max(r.x, p.x) > r.w * 0.7 && p.w < r.w + scene.w * 0.4)
      const under = over.filter((r) => mid > r.y + r.size * 0.02 && mid < r.y + r.size * 0.28)
      const through = over.filter((r) => mid < r.y - r.size * 0.15 && mid > r.y - r.size * 0.45)
      const covers = (list: Run[]) => list.length && list.reduce((n, r) => n + r.w, 0) > p.w * 0.6
      if (covers(under)) under.forEach((r) => (r.underline = true)), used.add(p)
      else if (covers(through)) through.forEach((r) => (r.strike = true)), used.add(p)
    } else if (!p.stroke && /^#/.test(p.color) && p.w * p.h < page * 0.2 && !white.test(p.color)) {
      const on = scene.runs.filter((r) => inside(p, r.x + 0.5, r.y - r.size * 0.3) && inside(p, r.x + r.w - 0.5, r.y - r.size * 0.3))
      if (on.length && p.h < on[0].size * 1.9 && p.w < Math.max(...on.map((r) => r.x + r.w)) - Math.min(...on.map((r) => r.x)) + on[0].size) on.forEach((r) => (r.back = p.color)), used.add(p)
    }
  }
  return scene.paints.filter((p) => !used.has(p))
}

export interface Grid extends Box {
  xs: number[]
  ys: number[]
  /** Which of the cell edges are drawn, to find cells that span columns. */
  cells: { row: number; col: number; span: number; fill?: string; runs: Run[] }[]
  color: string
  /** Column edges that are not drawn. */
  soft?: Set<number>
  /** Held together by its spacing alone. */
  bare?: boolean
}

const steps = (values: number[]) => {
  const out: number[] = []
  for (const v of values.sort((a, b) => a - b)) if (!out.length || v - out.at(-1)! > 3) out.push(v)
  return out
}

/** Clear strips between things that stand side by side. */
export function strips(parts: Box[], least = 9): [number, number][] {
  const out: [number, number][] = []
  let end = -1
  for (const p of [...parts].sort((a, b) => a.x - b.x)) {
    if (end >= 0 && p.x - end >= least) out.push([end, p.x])
    end = Math.max(end, p.x + p.w)
  }
  return out
}

/** Finds tables that are only lined up, with no lines drawn. */
export function lined(lines: Line[], paints: Paint[]): { grids: Grid[]; loose: Line[] } {
  const rows: Line[][] = []
  for (const l of lines) {
    const last = rows.at(-1)
    if (last && Math.abs(last[0].base - l.base) < l.size * 0.4) last.push(l)
    else rows.push([l])
  }
  const count = (l: Line) => l.runs.map((r) => r.text).join('').trim().split(/\s+/).length
  const grids: Grid[] = []
  const taken = new Set<Line>()
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].length < 2 || rows[i].some((l) => count(l) > 6)) continue
    let best = 0
    let region: Line[] = [...rows[i]]
    let cuts = strips(region, 0.8)
    const most = () => cuts.length
    for (let j = i + 1; j < rows.length; j++) {
      const size = rows[j][0].size
      if (rows[j][0].base - rows[j - 1][0].base > size * 2.6 || Math.abs(size - rows[i][0].size) > size * 0.35) break
      const next = [...region, ...rows[j]]
      const now = strips(next, 0.8)
      if (now.length < most() || now.length < rows[j].length - 1) break
      region = next
      cuts = now
      if (rows[j].length > 1) best = j
    }
    const body = rows.slice(i, best + 1)
    const cells = body.flat()
    const wide = strips(cells, 0.8)
    if (best <= i || wide.length < 1 || cells.reduce((n, l) => n + count(l), 0) / cells.length > 4) continue
    if (wide.length === 1 && (body.length < 3 || body.filter((r) => r.length > 1).length < 3)) continue
    if (body.filter((r) => r.length > 1).length < body.length * 0.6) continue
    const [x0, x1] = [Math.min(...cells.map((l) => l.x)), Math.max(...cells.map((l) => l.x + l.w))]
    const fills = paints.filter((p) => !p.stroke && !thin(p) && /^#/.test(p.color) && !white.test(p.color))
    const xs = [x0, ...wide.map(([a, b]) => (a + b) / 2), x1 + 2]
    const bases = body.map((r) => r[0].base)
    const pitch = (bases.at(-1)! - bases[0]) / (bases.length - 1)
    const ys = [bases[0] - pitch * 0.76, ...bases.slice(1).map((b, k) => b - Math.min(pitch, b - bases[k]) * 0.76), bases.at(-1)! + pitch * 0.24]
    grids.push({
      x: x0, y: ys[0], w: xs.at(-1)! - x0, h: ys.at(-1)! - ys[0], xs, ys, color: '#000000', bare: true,
      cells: body.flatMap((r, row) => xs.slice(1).map((x, col) => ({ row, col, span: 1, fill: fills.findLast((p) => inside(p, (Math.max(xs[col], x0) + x) / 2, bases[row] - 2, 0))?.color, runs: r.filter((l) => l.x + l.w / 2 > xs[col] && l.x + l.w / 2 < x).flatMap((l) => l.runs) }))),
    })
    cells.forEach((l) => taken.add(l))
    i = best
  }
  return { grids, loose: lines.filter((l) => !taken.has(l)) }
}

/** Finds tables drawn with lines. */
export function gridsOf(paints: Paint[], runs: Run[]): { grids: Grid[]; rest: Paint[]; loose: Run[] } {
  type Rule = { flat: boolean; at: number; from: number; to: number; color: string; paint: Paint }
  const rules: Rule[] = []
  for (const p of paints) {
    if (thin(p) && Math.max(p.w, p.h) > 6) rules.push(p.w > p.h ? { flat: true, at: p.y + p.h / 2, from: p.x, to: p.x + p.w, color: p.color, paint: p } : { flat: false, at: p.x + p.w / 2, from: p.y, to: p.y + p.h, color: p.color, paint: p })
    else if (p.stroke && p.w > 8 && p.h > 8)
      for (const [flat, at, from, to] of [[true, p.y, p.x, p.x + p.w], [true, p.y + p.h, p.x, p.x + p.w], [false, p.x, p.y, p.y + p.h], [false, p.x + p.w, p.y, p.y + p.h]] as const) rules.push({ flat, at, from, to, color: p.color, paint: p })
  }
  // Rules that touch belong together.
  const group = rules.map((_, i) => i)
  const root = (i: number): number => (group[i] === i ? i : (group[i] = root(group[i])))
  const touch = (a: Rule, b: Rule) => {
    if (a.flat === b.flat) return Math.abs(a.at - b.at) < 2 && Math.min(a.to, b.to) - Math.max(a.from, b.from) > -3
    return a.at > b.from - 3 && a.at < b.to + 3 && b.at > a.from - 3 && b.at < a.to + 3
  }
  if (rules.length < 4000) for (let i = 0; i < rules.length; i++) for (let j = 0; j < i; j++) if (root(i) !== root(j) && touch(rules[i], rules[j])) group[root(i)] = root(j)
  const sets = new Map<number, Rule[]>()
  rules.forEach((r, i) => sets.set(root(i), [...(sets.get(root(i)) ?? []), r]))

  const grids: Grid[] = []
  const used = new Set<Paint>()
  let loose = runs
  for (const set of sets.values()) {
    const xs = steps(set.filter((r) => !r.flat).map((r) => r.at))
    const ys = steps(set.filter((r) => r.flat).map((r) => r.at))
    if (xs.length < 2 || ys.length < 2 || (xs.length === 2 && ys.length === 2) || xs.length > 60 || ys.length > 400) continue
    const box = { x: xs[0], y: ys[0], w: xs.at(-1)! - xs[0], h: ys.at(-1)! - ys[0] }
    const mine = loose.filter((r) => inside(box, r.x + r.w / 2, r.y - r.size * 0.3, 0))
    if (mine.length < 2) continue
    for (let i = ys.length - 2; i > 0; i--) if (ys[i] - ys[i - 1] < 6 && !mine.some((r) => r.y > ys[i - 1] && r.y < ys[i])) ys.splice(i, 1)
    const lines = set.length
    // Boxes and arrows of a chart also meet at right angles. A table has words in most of its cells and little else inside.
    const other = paints.filter((p) => p.color !== 'text' && !set.some((r) => r.paint === p) && inside(box, p.x + p.w / 2, p.y + p.h / 2) && (p.stroke ? p.w > 3 && p.h > 3 : false)).length
    const slanted = paints.some((p) => p.color === 'text' && inside(box, p.x + p.w / 2, p.y + p.h / 2))
    if (other > lines * 0.25 || (slanted && lines > 40)) continue
    const drawn = (x: number, y: number) => set.some((r) => !r.flat && Math.abs(r.at - x) < 3 && r.from < y && r.to > y)
    const ruled = (y: number, x: number) => set.some((r) => r.flat && Math.abs(r.at - y) < 3 && r.from < x && r.to > x)
    // Amounts often stand at the far side of a wide cell. They get a column of their own.
    const soft = new Set<number>()
    const segments = linesOf(mine)
    for (let i = xs.length - 2; i >= 0; i--) {
      const own = segments.filter((l) => l.x + l.w / 2 > xs[i] && l.x + l.w / 2 < xs[i + 1])
      const cuts = strips(own.filter((l) => own.some((o) => o !== l && Math.abs(o.base - l.base) < l.size * 0.5)))
      if (cuts.length && cuts.length < 12) {
        const at = cuts.map(([a, b]) => (a + b) / 2)
        at.forEach((x) => soft.add(x))
        xs.splice(i + 1, 0, ...at)
      }
    }
    const wall = (x: number, y: number, row: number) => (soft.has(x) ? segments.some((l) => l.base > ys[row] && l.base < ys[row + 1] && l.x > x) && !segments.some((l) => l.base > ys[row] && l.base < ys[row + 1] && l.x < x && l.x + l.w > x) : drawn(x, y))
    const cells: Grid['cells'] = []
    for (let row = 0; row < ys.length - 1; row++) {
      const middle = (ys[row] + ys[row + 1]) / 2
      for (let col = 0; col < xs.length - 1; ) {
        let end = col + 1
        while (end < xs.length - 1 && !wall(xs[end], middle, row)) end++
        const cell = { x: xs[col], y: ys[row], w: xs[end] - xs[col], h: ys[row + 1] - ys[row] }
        const fill = paints.findLast((p) => !p.stroke && !thin(p) && /^#/.test(p.color) && !white.test(p.color) && inside(p, cell.x + cell.w / 2, middle, 0) && p.w * p.h < box.w * box.h * 1.1)
        if (fill) used.add(fill)
        cells.push({ row, col, span: end - col, fill: fill?.color, runs: mine.filter((r) => inside(cell, r.x + Math.min(r.w / 2, 20), r.y - r.size * 0.3, 0)) })
        col = end
      }
    }
    const full = cells.filter((c) => c.runs.length).length
    const closed = cells.filter((c) => {
      const x = (xs[c.col] + xs[c.col + c.span]) / 2
      return ruled(ys[c.row], x) && ruled(ys[c.row + 1], x)
    }).length
    if (full < cells.length * 0.3 || full < 2 || closed < cells.length * 0.75) {
      for (const c of cells) if (c.fill) paints.forEach((p) => p.color === c.fill && used.delete(p))
      continue
    }
    set.forEach((r) => used.add(r.paint))
    loose = loose.filter((r) => !mine.includes(r))
    grids.push({ ...box, xs, ys, cells, color: set[0].color, soft })
  }
  return { grids, rest: paints.filter((p) => !used.has(p) && !grids.some((g) => !p.stroke && inside(g, p.x + p.w / 2, p.y + p.h / 2) && p.w * p.h <= g.w * g.h * 1.1)), loose }
}

/** Drawings such as charts: groups of shapes close together, with the words on them. */
export function drawingsOf(paints: Paint[], scene: Scene): Box[] {
  const page = scene.w * scene.h
  const parts = paints.filter((p) => p.w * p.h < page * 0.85 && !(thin(p) && Math.max(p.w, p.h) > scene.w * 0.4) && (p.stroke || !white.test(p.color)))
  const boxes: (Box & { n: number })[] = []
  for (const p of parts) {
    let now: Box & { n: number } = { x: p.x, y: p.y, w: p.w, h: p.h, n: 1 }
    for (let i = boxes.length - 1; i >= 0; i--) {
      const b = boxes[i]
      if (now.x > b.x + b.w + 14 || b.x > now.x + now.w + 14 || now.y > b.y + b.h + 14 || b.y > now.y + now.h + 14) continue
      const [x, y] = [Math.min(b.x, now.x), Math.min(b.y, now.y)]
      now = { x, y, w: Math.max(b.x + b.w, now.x + now.w) - x, h: Math.max(b.y + b.h, now.y + now.h) - y, n: b.n + now.n }
      boxes.splice(i, 1)
    }
    boxes.push(now)
  }
  // Pieces that touch are one drawing.
  for (let i = 0; i < boxes.length; i++)
    for (let j = 0; j < i; j++) {
      const [a, b] = [boxes[j], boxes[i]]
      if (a.x > b.x + b.w + 14 || b.x > a.x + a.w + 14 || a.y > b.y + b.h + 14 || b.y > a.y + a.h + 14) continue
      const [x, y] = [Math.min(a.x, b.x), Math.min(a.y, b.y)]
      boxes[j] = { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y, n: a.n + b.n }
      boxes.splice(i, 1)
      i = 0
      break
    }
  return boxes.filter((b) => b.w > 24 && b.h > 24 && b.n > 2).map(({ x, y, w, h }) => ({ x: Math.max(0, x - 1), y: Math.max(0, y - 1), w: Math.min(scene.w - x, w + 2), h: Math.min(scene.h - y, h + 2) }))
}
