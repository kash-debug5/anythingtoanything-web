/* Tables and structured data. Everything passes through plain values, or rows of cells. */
export type Cell = string | number | boolean | Date | null
export type Sheet = { name: string; rows: Cell[][] }

const bom = (s: string) => s.replace(/^\ufeff/, '')

/** Reads bytes as text, also where they are UTF-16 or an older Windows file. */
export async function readText(file: Blob): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return bom(new TextDecoder('utf-16le').decode(bytes))
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return bom(new TextDecoder('utf-16be').decode(bytes))
  try {
    return bom(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

export function parseCsv(text: string, mark?: string): string[][] {
  // Spreadsheets in many countries separate with semicolons, since a comma is their decimal point.
  const head = text.slice(0, 5000).replace(/"[^"]*"/g, '').split(/\r?\n/).slice(0, 5).join('\n')
  const sep = mark ?? [',', ';', '\t', '|'].map((c) => [c, head.split(c).length] as const).sort((a, b) => b[1] - a[1])[0][0]
  const rows: string[][] = [[]]
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') cell += text[++i]
        else quoted = false
      } else cell += c
    } else if (c === '"' && !cell) quoted = true
    else if (c === sep) {
      rows.at(-1)!.push(cell)
      cell = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      rows.at(-1)!.push(cell)
      cell = ''
      rows.push([])
    } else cell += c
  }
  rows.at(-1)!.push(cell)
  if (rows.at(-1)!.length === 1 && !rows.at(-1)![0]) rows.pop()
  return rows
}

export const show = (v: unknown): string =>
  v == null ? '' : v instanceof Date ? v.toISOString().replace(/T00:00:00\.000Z$/, '').replace(/\.000Z$/, 'Z') : typeof v === 'object' ? JSON.stringify(v) : String(v)

export const toCsv = (rows: Cell[][], sep = ',') =>
  rows
    .map((r) =>
      r
        .map((c) => {
          const t = show(c)
          return t.includes(sep) || /["\r\n]/.test(t) || t !== t.trim() ? `"${t.replace(/"/g, '""')}"` : t
        })
        .join(sep),
    )
    .join('\r\n')

/** Turns text into a number, true or false where that loses nothing. "007" and long card numbers stay text. */
export function typed(text: string): Cell {
  if (/^-?(0|[1-9]\d{0,14})(\.\d{1,14})?$/.test(text) && String(Number(text)).length <= 16 && (text.includes('.') || Number(text) === Number(BigInt(text)))) return Number(text)
  if (/^(true|false)$/i.test(text)) return /^t/i.test(text)
  return text === '' ? null : text
}

/** How many columns the longest row has. */
const widest = (rows: Cell[][]) => rows.reduce((n, r) => Math.max(n, r.length), 0)

/** Rows as a list of records, named by the first row. */
export function toRecords(rows: Cell[][]): Record<string, unknown>[] {
  const [head = [], ...rest] = rows
  const used = new Map<string, number>()
  const names = Array.from({ length: Math.max(0, ...rows.map((r) => r.length)) }, (_, i) => {
    const name = show(head[i]) || `column ${i + 1}`
    const n = (used.get(name) ?? 0) + 1
    used.set(name, n)
    return n > 1 ? `${name} ${n}` : name
  })
  return rest.filter((r) => r.some((c) => c != null && c !== '')).map((r) => Object.fromEntries(names.map((n, i) => [n, r[i] instanceof Date ? show(r[i]) : (r[i] ?? null)])))
}

/** Any value as rows. Nested parts become columns such as "address.city". */
export function toRows(value: unknown): Cell[][] {
  let list = value
  // A single named list, such as {"people": [...]}, is the table itself. XML nests one level deeper.
  for (let depth = 0; depth < 3 && list && typeof list === 'object' && !Array.isArray(list) && !(list instanceof Date); depth++) {
    const inside: unknown[] = Object.values(list)
    const lists = inside.filter((v) => Array.isArray(v) && v.some((x) => x && typeof x === 'object'))
    if (lists.length === 1 && inside.every((v) => v === lists[0] || typeof v !== 'object' || v === null)) list = lists[0]
    else if (inside.length === 1 && inside[0] && typeof inside[0] === 'object') list = inside[0]
    else break
  }
  const items = Array.isArray(list) ? list : [list]
  if (items.length && items.every((x) => Array.isArray(x))) return (items as unknown[][]).map((r) => r.map((c) => (c && typeof c === 'object' && !(c instanceof Date) ? JSON.stringify(c) : (c as Cell))))
  if (items.every((x) => x === null || typeof x !== 'object' || x instanceof Date)) return [['value'], ...items.map((x) => [x as Cell])]
  const names: string[] = []
  const seen = new Set<string>()
  const flat = items.map((item) => {
    const row = new Map<string, Cell>()
    const walk = (v: unknown, path: string) => {
      if (v && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date) && Object.keys(v).length) for (const [k, x] of Object.entries(v)) walk(x, path ? `${path}.${k}` : k)
      else {
        const name = path || 'value'
        if (!seen.has(name)) seen.add(name), names.push(name)
        row.set(name, Array.isArray(v) ? (v.every((x) => typeof x !== 'object') ? v.join(', ') : JSON.stringify(v)) : v && typeof v === 'object' && !(v instanceof Date) ? '' : (v as Cell))
      }
    }
    walk(item, '')
    return row
  })
  return [names, ...flat.map((r) => names.map((n) => r.get(n) ?? null))]
}

const xmlName = (s: string) => s.trim().replace(/[^\p{L}\p{N}._-]+/gu, '_').replace(/^(?=[^\p{L}_])/u, '_') || 'item'
const named = (v: unknown): unknown =>
  Array.isArray(v) ? v.map(named) : v instanceof Date ? show(v) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k.startsWith('@') ? `@${xmlName(k.slice(1))}` : k === '#text' ? k : xmlName(k), named(x)])) : v

export async function parseData(text: string, from: string): Promise<unknown> {
  const wrong = (why: unknown) => new Error(`This is not valid ${from.toUpperCase()}: ${String((why as Error)?.message ?? why).split('\n')[0]}`)
  try {
    if (from === 'json') return JSON.parse(text.trim() || 'null')
    if (from === 'jsonl') return text.split(/\r?\n/).filter((l) => l.trim()).map((l) => JSON.parse(l))
    if (from === 'yaml') {
      const { parseAllDocuments } = await import('yaml')
      const docs = parseAllDocuments(text) as { errors: Error[]; toJS(): unknown }[]
      for (const d of docs) if (d.errors[0]) throw d.errors[0]
      return docs.length === 1 ? docs[0].toJS() : docs.map((d) => d.toJS())
    }
    if (from === 'toml') return (await import('smol-toml')).parse(text)
    if (from === 'xml') {
      const { XMLParser, XMLValidator } = await import('fast-xml-parser')
      const ok = XMLValidator.validate(text, { allowBooleanAttributes: true })
      if (ok !== true) throw new Error(`${ok.err.msg} (line ${ok.err.line})`)
      const value = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@', parseTagValue: false, parseAttributeValue: false, ignoreDeclaration: true, ignorePiTags: true, processEntities: true }).parse(text)
      const read = (v: unknown): unknown => (typeof v === 'string' ? typed(v) : Array.isArray(v) ? v.map(read) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, read(x)])) : v)
      return read(value)
    }
  } catch (e) {
    throw wrong(e)
  }
  throw wrong('unknown type')
}

/** TOML has no "nothing", and wants a table at the top. */
const forToml = (v: unknown): unknown => (Array.isArray(v) ? v.filter((x) => x != null).map(forToml) : v && typeof v === 'object' && !(v instanceof Date) ? Object.fromEntries(Object.entries(v).filter(([, x]) => x != null).map(([k, x]) => [k, forToml(x)])) : v)

export async function writeData(value: unknown, to: string): Promise<string> {
  if (to === 'json') return `${JSON.stringify(value, null, 2)}\n`
  if (to === 'jsonl') return `${(Array.isArray(value) ? value : [value]).map((v) => JSON.stringify(v)).join('\n')}\n`
  if (to === 'yaml') return (await import('yaml')).stringify(value, { lineWidth: 0 })
  if (to === 'toml') return `${(await import('smol-toml')).stringify((Array.isArray(value) || !value || typeof value !== 'object' ? { items: forToml(Array.isArray(value) ? value : [value]) } : forToml(value)) as Record<string, unknown>)}\n`
  const { XMLBuilder } = await import('fast-xml-parser')
  const plain = named(value)
  const single = plain && typeof plain === 'object' && !Array.isArray(plain) && Object.keys(plain).length === 1 && !Array.isArray(Object.values(plain)[0]) && typeof Object.values(plain)[0] === 'object'
  const root = single ? plain : { root: Array.isArray(plain) ? { item: plain } : plain }
  return `<?xml version="1.0" encoding="UTF-8"?>\n${new XMLBuilder({ ignoreAttributes: false, attributeNamePrefix: '@', format: true, suppressEmptyNode: true }).build(root)}`
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
export const tableHtml = (rows: Cell[][]) => {
  const [head = [], ...rest] = rows
  const wide = widest(rows)
  const line = (r: Cell[], tag: string) => `<tr>${Array.from({ length: wide }, (_, i) => `<${tag}${typeof r[i] === 'number' ? ' class="n"' : ''}>${esc(show(r[i])).replace(/\n/g, '<br>')}</${tag}>`).join('')}</tr>`
  return `<table>\n<thead>${line(head, 'th')}</thead>\n<tbody>\n${rest.map((r) => line(r, 'td')).join('\n')}\n</tbody>\n</table>`
}
export const tableMd = (rows: Cell[][]) => {
  const n = widest(rows)
  const line = (r: Cell[]) => `| ${Array.from({ length: n }, (_, i) => show(r[i]).replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>')).join(' | ')} |`
  return [line(rows[0]), `|${' --- |'.repeat(n)}`, ...rows.slice(1).map(line)].join('\n')
}

export async function readSheets(file: Blob): Promise<Sheet[]> {
  const { default: readXlsx } = await import('read-excel-file/browser')
  const sheets = await readXlsx(file as File)
  return sheets
    .map(({ sheet, data }) => {
      const rows = (data as Cell[][]).map((r) => r.map((c) => (typeof c === 'number' ? Math.round(c * 1e12) / 1e12 : c)))
      while (rows.length && rows.at(-1)!.every((c) => c == null || c === '')) rows.pop()
      return { name: sheet, rows }
    })
    .filter((s) => s.rows.length)
}

export async function writeSheets(sheets: Sheet[], lines = false): Promise<Blob> {
  const { default: writeXlsx } = await import('write-excel-file/browser')
  const used = new Set<string>()
  const title = (s: string) => {
    const base = s.replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 28) || 'Sheet'
    let name = base
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base} ${n}`
    used.add(name.toLowerCase())
    return name
  }
  return writeXlsx(
    sheets.map(({ name, rows }) => {
      const wide = Math.max(1, ...rows.map((r) => r.length))
      return {
        sheet: title(name),
        stickyRowsCount: rows.length > 1 ? 1 : 0,
        columns: Array.from({ length: wide }, (_, c) => ({ width: Math.min(60, Math.max(9, ...rows.slice(0, 400).map((r) => show(r[c]).split('\n').reduce((n, l) => Math.max(n, l.length), 0) + 2))) })),
        data: rows.map((r, i) => Array.from({ length: wide }, (_, c) => (r[c] == null || r[c] === '' ? (lines ? { value: ' ', borderStyle: 'thin' as const, borderColor: '#c4c8d6' } : null) : { value: r[c], ...(lines ? { borderStyle: 'thin' as const, borderColor: '#c4c8d6' } : {}), ...(r[c] instanceof Date ? { format: 'yyyy-mm-dd' } : {}), ...(i === 0 ? { fontWeight: 'bold' as const, ...(lines ? { backgroundColor: '#eef0f7' } : {}) } : {}) }))),
      }
    }) as never,
    { fontFamily: 'Calibri', fontSize: 11 },
  ).toBlob()
}

/** Reads a dBase table: a list of fields, then rows of fixed width. */
export async function readDbf(file: Blob): Promise<Cell[][]> {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const d = new DataView(bytes.buffer)
  if (bytes.length < 33) throw new Error('This is not a readable DBF file.')
  const [count, start, wide] = [d.getUint32(4, true), d.getUint16(8, true), d.getUint16(10, true)]
  const pages: Record<number, string> = { 0x01: 'ibm437', 0x02: 'ibm850', 0x26: 'ibm866', 0x57: 'windows-1252', 0x65: 'ibm866', 0xc8: 'windows-1250', 0xc9: 'windows-1251', 0x4d: 'gbk', 0x4f: 'big5', 0x7b: 'shift_jis' }
  const fields: { name: string; type: string; size: number }[] = []
  for (let at = 32; at + 32 <= start && bytes[at] !== 0x0d; at += 32) fields.push({ name: String.fromCharCode(...bytes.subarray(at, at + 11)).split('\0')[0], type: String.fromCharCode(bytes[at + 11]), size: bytes[at + 16] })
  if (!fields.length || !wide) throw new Error('This is not a readable DBF file.')
  const body = bytes.subarray(start, start + count * wide)
  let read: TextDecoder
  try {
    // Many programs never fill in which alphabet they used, so UTF-8 is tried first.
    new TextDecoder('utf-8', { fatal: true }).decode(body)
    read = new TextDecoder()
  } catch {
    try {
      read = new TextDecoder(pages[bytes[29]] ?? 'windows-1252')
    } catch {
      read = new TextDecoder('windows-1252')
    }
  }
  const rows: Cell[][] = [fields.map((x) => x.name)]
  for (let at = 0; at + wide <= body.length; at += wide) {
    if (body[at] === 0x2a) continue
    let x = at + 1
    rows.push(
      fields.map(({ type, size }) => {
        const raw = read.decode(body.subarray(x, x + size)).replace(/\0/g, '')
        x += size
        const text = type === 'C' ? raw.trimEnd() : raw.trim()
        if (!text) return null
        if (type === 'N' || type === 'F') return Number.isFinite(Number(text)) ? Number(text) : null
        if (type === 'L') return /^[yt]$/i.test(text) ? true : /^[nf]$/i.test(text) ? false : null
        if (type === 'D') return text.replace(/^(\d{4})(\d\d)(\d\d)$/, '$1-$2-$3')
        return text
      }),
    )
  }
  return rows
}

/** Asks for every column on one page's width, for workbooks that say nothing about printing. */
export async function fitColumns(workbook: Blob, force = false): Promise<Blob> {
  const { unzipSync, zipSync, strFromU8, strToU8 } = await import('fflate')
  const parts = unzipSync(new Uint8Array(await workbook.arrayBuffer()))
  // Which cell styles show a date, and how much room the longest needs.
  const dated = new Map<string, number>()
  if (parts['xl/styles.xml']) {
    let styles = strFromU8(parts['xl/styles.xml'])
    // A font without a name would be drawn in a serif one. Excel uses the workbook's main font.
    const main = /<(?:\w+:)?font\b[^>]*>(?:(?!<\/(?:\w+:)?font>).)*?<(?:\w+:)?name val="([^"]+)"/s.exec(styles)?.[1] ?? 'Calibri'
    styles = styles.replace(/<((?:\w+:)?)font>((?:(?!<\/(?:\w+:)?font>).)*)<\/(?:\w+:)?font>/gs, (whole, p: string, inside: string) => (/<(?:\w+:)?name /.test(inside) ? whole : `<${p}font>${inside}<${p}name val="${main}"/></${p}font>`))
    parts['xl/styles.xml'] = strToU8(styles)
    const custom = new Map([...styles.matchAll(/<(?:\w+:)?numFmt [^>]*>/g)].map(([m]) => [/numFmtId="(\d+)"/.exec(m)?.[1] ?? '', /formatCode="([^"]*)"/.exec(m)?.[1] ?? '']))
    const cells = /<(?:\w+:)?cellXfs[^>]*>(.*?)<\/(?:\w+:)?cellXfs>/s.exec(styles)?.[1] ?? ''
    ;[...cells.matchAll(/<(?:\w+:)?xf\b[^>]*>/g)].forEach(([xf], i) => {
      const id = /numFmtId="(\d+)"/.exec(xf)?.[1] ?? '0'
      const code = (custom.get(id) ?? (+id === 22 ? 'yyyy-mm-dd hh:mm' : +id >= 14 && +id <= 17 ? 'yyyy-mm-dd' : '')).replace(/\[[^\]]*\]|"[^"]*"|&quot;.*?&quot;|\\./g, 'x')
      if (/[ymd]/i.test(code) && !/[#0?]/.test(code)) dated.set(String(i), Math.max(10, code.replace(/;.*/, '').replace(/mmmm|dddd/gi, 'September').length) + 1.7)
    })
  }
  for (const name of Object.keys(parts).filter((n) => /^xl\/worksheets\/[^/]+\.xml$/.test(n))) {
    let s = strFromU8(parts[name])
    const p = /^(?:<\?xml[^>]*>\s*)?<(\w+:)?worksheet/.exec(s)?.[1] ?? ''
    // Dates in a column that is too narrow print as ####, so those columns are widened.
    const need = new Map<number, number>()
    for (const [, col, style] of s.matchAll(/<(?:\w+:)?c r="([A-Z]+)\d+" s="(\d+)"(?: t="n")?\s*>/g)) {
      const w = dated.get(style)
      if (!w) continue
      const c = [...col].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0)
      need.set(c, Math.max(need.get(c) ?? 0, w))
    }
    if (need.size) s = widen(s, p, need)
    if (!force && /fitToPage="(1|true)"|<(\w+:)?rowBreaks|<(\w+:)?colBreaks|<(\w+:)?pageSetup[^>]*scale="/.test(s)) continue
    const widths = [...s.matchAll(/<(?:\w+:)?col\s[^>]*>/g)].map((m) => {
      const at = (k: string) => Number(new RegExp(`\\b${k}="([\\d.]+)"`).exec(m[0])?.[1] ?? 0)
      return [at('min'), at('max'), at('width') || 8.4]
    })
    const last = /<(?:\w+:)?dimension ref="[A-Z]+\d+:([A-Z]+)\d+"/.exec(s)?.[1] ?? ''
    const columns = Math.min(200, Math.max([...last].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0), 1))
    let total = 0
    for (let c = 1; c <= columns; c++) total += widths.find(([a, b]) => c >= a && c <= b)?.[2] ?? 8.4
    const setup = /<(?:\w+:)?pageSetup[^>]*>/.exec(s)?.[0]
    const asked = setup && /orientation="(\w+)"/.exec(setup)?.[1]
    const paper = (setup && /paperSize="(\d+)"/.exec(setup)?.[1]) ?? '9'
    s = s.replace(/<(?:\w+:)?pageSetup[^>]*\/>/, '')
    const fit = `<${p}pageSetUpPr fitToPage="1"/>`
    if (/<(?:\w+:)?sheetPr[^>]*\/>/.test(s)) s = s.replace(/<((?:\w+:)?sheetPr)([^>]*)\/>/, `<$1$2>${fit}</$1>`)
    else if (/<\/(?:\w+:)?sheetPr>/.test(s)) s = s.replace(/<(?:\w+:)?pageSetUpPr[^>]*\/>/, '').replace(/<\/(?:\w+:)?sheetPr>/, (m) => fit + m)
    else s = s.replace(/<(?:\w+:)?worksheet[^>]*>/, (m) => `${m}<${p}sheetPr>${fit}</${p}sheetPr>`)
    const page = `<${p}pageSetup paperSize="${paper}" fitToWidth="1" fitToHeight="0" orientation="${asked && asked !== 'default' ? asked : total > 95 ? 'landscape' : 'portrait'}"/>`
    const end = s.lastIndexOf('</') // of the sheet itself
    const after = s.search(/<\/(?:\w+:)?sheetData>|<(?:\w+:)?sheetData\/>/)
    const next = s.slice(after).search(/<(?:\w+:)?(headerFooter|rowBreaks|colBreaks|customProperties|cellWatches|ignoredErrors|smartTags|drawing|legacyDrawing|legacyDrawingHF|picture|oleObjects|controls|webPublishItems|tableParts|extLst)\b/)
    const at = next < 0 ? end : after + next
    parts[name] = strToU8(s.slice(0, at) + page + s.slice(at))
  }
  return new Blob([zipSync(parts, { level: 1 }) as Uint8Array<ArrayBuffer>])
}

/** Gives the listed columns at least the room they need, and leaves all others alone. */
function widen(sheet: string, p: string, need: Map<number, number>): string {
  const old = /<(?:\w+:)?cols>(.*?)<\/(?:\w+:)?cols>/s.exec(sheet)
  const own = [...(old?.[1] ?? '').matchAll(/<(?:\w+:)?col\s([^>]*?)\/?>/g)].map(([, a]) => {
    const at = (k: string) => new RegExp(`\\b${k}="([^"]*)"`).exec(a)?.[1]
    return { min: Number(at('min')), max: Number(at('max')), width: Number(at('width') ?? 0), rest: a.replace(/\b(min|max|width|customWidth|bestFit)="[^"]*"/g, '').trim() }
  })
  const cols: string[] = []
  const put = (min: number, max: number, width: number, rest: string) => cols.push(`<${p}col min="${min}" max="${max}"${width ? ` width="${width}" customWidth="1"` : ''}${rest ? ` ${rest}` : ''}/>`)
  const wanted = [...need].sort((a, b) => a[0] - b[0])
  for (const c of own) {
    let from = c.min
    for (const [n, w] of wanted) {
      if (n < c.min || n > c.max || c.width >= w || /hidden="(1|true)"/.test(c.rest)) continue
      if (n > from) put(from, n - 1, c.width, c.rest)
      put(n, n, w, c.rest)
      from = n + 1
    }
    if (from <= c.max) put(from, c.max, c.width, c.rest)
  }
  for (const [n, w] of wanted) if (w > 8.4 && !own.some((c) => n >= c.min && n <= c.max)) put(n, n, w, '')
  const at = (c: string) => Number(/min="(\d+)"/.exec(c)![1])
  const made = `<${p}cols>${cols.sort((a, b) => at(a) - at(b)).join('')}</${p}cols>`
  if (old) return sheet.replace(old[0], made)
  return sheet.replace(/<(?:\w+:)?sheetData\b/, (m) => made + m)
}

/** Tables from a web page or from Excel's XML of 2003. Many websites and banks save these with the ending .xls. */
export function tablesIn(text: string): Sheet[] {
  if (/<(\w+:)?Workbook[\s>]/.test(text.slice(0, 3000))) {
    const doc = new DOMParser().parseFromString(text, 'text/xml')
    const all = (e: Element | Document, name: string) => [...e.getElementsByTagName('*')].filter((x) => x.localName === name)
    const index = (e: Element) => Number([...e.attributes].find((a) => a.localName === 'Index')?.value) || 0
    return all(doc, 'Worksheet').map((sheet, i) => {
      const rows: Cell[][] = []
      for (const row of all(sheet, 'Row')) {
        // Empty rows and cells are left out, and the next one says where it stands.
        while (rows.length + 1 < index(row)) rows.push([])
        const cells: Cell[] = []
        for (const cell of all(row, 'Cell')) {
          while (cells.length + 1 < index(cell)) cells.push(null)
          const data = all(cell, 'Data')[0]
          const value = data?.textContent ?? ''
          const type = [...(data?.attributes ?? [])].find((a) => a.localName === 'Type')?.value
          cells.push(type === 'Number' ? Number(value) : type === 'Boolean' ? value === '1' : type === 'DateTime' ? new Date(`${value.replace(/Z$/, '')}Z`) : value || null)
        }
        rows.push(cells)
      }
      return { name: [...sheet.attributes].find((a) => a.localName === 'Name')?.value ?? `Sheet ${i + 1}`, rows }
    })
  }
  const page = new DOMParser().parseFromString(text, 'text/html')
  const tables = [...page.querySelectorAll('table')].filter((t) => !t.querySelector('table'))
  return tables.map((table, i) => ({
    name: table.caption?.textContent?.trim().slice(0, 31) || `Table ${i + 1}`,
    rows: [...table.rows].map((row) => [...row.cells].flatMap((c) => [typed((c.textContent ?? '').replace(/\s+/g, ' ').trim()), ...Array<Cell>(Math.max(0, Math.min(200, c.colSpan) - 1)).fill(null)])),
  }))
}
