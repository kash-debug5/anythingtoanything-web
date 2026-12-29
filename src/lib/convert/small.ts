import type { Cell } from './data'
import { parseCsv, toCsv, toRecords } from './data'

/* Subtitles, contacts, calendars and fonts. */
interface Cue {
  from: number
  to: number
  text: string
}
const seconds = (t: string) => t.trim().replace(',', '.').split(':').reduce((n, p) => n * 60 + Number(p), 0)
const clock = (t: number, comma: string, digits = 3) => {
  const ms = Math.round(t * 1000)
  const two = (n: number) => String(n).padStart(2, '0')
  return `${two(Math.floor(ms / 3_600_000))}:${two(Math.floor(ms / 60_000) % 60)}:${two(Math.floor(ms / 1000) % 60)}${comma}${String(ms % 1000).padStart(3, '0').slice(0, digits)}`
}

export function readCues(text: string, from: string): Cue[] {
  const t = text.replace(/\r\n?/g, '\n')
  let cues: Cue[]
  if (from === 'ass') {
    const order = (/^\[Events\][\s\S]*?^Format:\s*(.+)$/im.exec(t)?.[1] ?? 'Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text').split(',').map((s) => s.trim().toLowerCase())
    cues = t.split('\n').filter((l) => /^Dialogue:/i.test(l)).map((l) => {
      const parts = l.replace(/^Dialogue:\s*/i, '').split(',')
      const cell = (name: string) => (name === 'text' ? parts.slice(order.length - 1).join(',') : parts[order.indexOf(name)])
      return { from: seconds(cell('start')), to: seconds(cell('end')), text: cell('text').replace(/\{\\i1\}/g, '<i>').replace(/\{\\i0\}/g, '</i>').replace(/\{\\b1\}/g, '<b>').replace(/\{\\b0\}/g, '</b>').replace(/\{[^}]*\}/g, '').replace(/\\N/gi, '\n').replace(/\\h/g, ' ') }
    }).sort((a, b) => a.from - b.from)
  } else {
    const time = from === 'sbv' ? /^(\d+:\d\d:\d\d[.,]\d+),(\d+:\d\d:\d\d[.,]\d+)/ : /^\s*((?:\d+:)?\d+:\d\d[.,]\d+)\s*-->\s*((?:\d+:)?\d+:\d\d[.,]\d+)/
    cues = []
    let open: Cue | null = null
    const lines = t.split('\n')
    lines.forEach((line, i) => {
      const m = time.exec(line)
      if (m) {
        open = { from: seconds(m[1]), to: seconds(m[2]), text: '' }
        cues.push(open)
      } else if (open) {
        // A lone number or name just before a time is the next cue's label, not words.
        if (!line.trim() && (!lines[i + 1]?.trim() || time.test(lines[i + 1]) || time.test(lines[i + 2] ?? '') || /^(NOTE|STYLE|REGION)/.test(lines[i + 1]))) open = null
        else open.text += (open.text ? '\n' : '') + line
      }
    })
  }
  cues = cues.map((c) => ({ ...c, text: c.text.trim() })).filter((c) => c.text && c.to >= c.from)
  if (!cues.length) throw new Error('There are no timed lines in this file, so it does not look like subtitles.')
  return cues
}

const plain = (s: string) => s.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')

export function writeCues(cues: Cue[], to: string): string {
  if (to === 'srt') return cues.map((c, i) => `${i + 1}\n${clock(c.from, ',')} --> ${clock(c.to, ',')}\n${c.text.replace(/<(?!\/?[biu]>|\/?font)[^>]+>/gi, '')}\n`).join('\n')
  if (to === 'vtt') return `WEBVTT\n\n${cues.map((c) => `${clock(c.from, '.')} --> ${clock(c.to, '.')}\n${c.text.replace(/<\/?font[^>]*>/gi, '')}\n`).join('\n')}`
  if (to === 'sbv') return cues.map((c) => `${clock(c.from, '.').slice(1)},${clock(c.to, '.').slice(1)}\n${plain(c.text)}\n`).join('\n')
  if (to === 'csv') return toCsv([['start', 'end', 'text'], ...cues.map((c): Cell[] => [clock(c.from, '.'), clock(c.to, '.'), plain(c.text)])])
  if (to === 'txt') return `${cues.map((c) => plain(c.text)).filter((s, i, a) => s !== a[i - 1]).join('\n')}\n`
  const at = (t: number) => clock(t, '.', 2).slice(1)
  const text = (s: string) => plain(s.replace(/<i>/gi, '{\\i1}').replace(/<\/i>/gi, '{\\i0}').replace(/<b>/gi, '{\\b1}').replace(/<\/b>/gi, '{\\b0}')).replace(/\n/g, '\\N')
  return `[Script Info]\nScriptType: v4.00+\nPlayResX: 1920\nPlayResY: 1080\nWrapStyle: 0\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Default,Arial,64,&H00FFFFFF,&H000000FF,&H00000000,&H64000000,0,0,0,0,100,100,0,0,1,3,1,2,60,60,50,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n${cues.map((c) => `Dialogue: 0,${at(c.from)},${at(c.to)},Default,,0,0,0,,${text(c.text)}`).join('\n')}\n`
}

/* vCard and iCalendar share one way of writing: NAME;PARAM=X:value, with long lines folded. */
interface Entry {
  name: string
  params: string
  value: string
}
function entries(text: string): Entry[] {
  const lines = text.replace(/\r\n?/g, '\n').replace(/=\n/g, '=\u0001').replace(/\n[ \t]/g, '').split('\n')
  return lines.flatMap((line) => {
    const m = /^(?:[\w-]+\.)?([\w-]+)((?:;(?:[^":;]|"[^"]*")*)*):(.*)$/s.exec(line)
    if (!m) return []
    let value = m[3].replace(/=\u0001/g, '')
    if (/QUOTED-PRINTABLE/i.test(m[2])) value = new TextDecoder(/CHARSET=([\w-]+)/i.exec(m[2])?.[1] ?? 'utf-8').decode(Uint8Array.from(value.replace(/=([\dA-F]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))), (c) => c.charCodeAt(0)))
    return [{ name: m[1].toUpperCase(), params: m[2].toUpperCase(), value }]
  })
}
const unslash = (s: string) => s.replace(/\\n/gi, '\n').replace(/\\([,;\\:])/g, '$1').trim()
const split = (s: string) => s.split(/(?<!\\);/).map(unslash)

/** Lists one row per contact, with a column for each phone, mail and address found. */
export function vcfToRows(text: string): Cell[][] {
  const people: Map<string, string>[] = []
  let now: Map<string, string> | null = null
  const order = ['Name', 'First name', 'Last name', 'Company', 'Title']
  const put = (key: string, value: string) => {
    if (!now || !value) return
    let name = key
    for (let n = 2; now.has(name); n++) name = `${key} ${n}`
    now.set(name, value)
    if (!order.includes(name)) order.push(name)
  }
  for (const { name, params, value } of entries(text)) {
    const kind = /(CELL|HOME|WORK|FAX|IPHONE|MAIN)/.exec(params.replace(/INTERNET|VOICE|PREF/g, ''))?.[1]
    const label = kind ? ` (${kind === 'CELL' || kind === 'IPHONE' ? 'mobile' : kind.toLowerCase()})` : ''
    if (name === 'BEGIN') people.push((now = new Map()))
    else if (name === 'END') now = null
    else if (name === 'FN') put('Name', unslash(value))
    else if (name === 'N') {
      const [last, first, middle] = split(value)
      put('First name', [first, middle].filter(Boolean).join(' '))
      put('Last name', last)
    } else if (name === 'ORG') put('Company', split(value).filter(Boolean).join(', '))
    else if (name === 'TITLE') put('Title', unslash(value))
    else if (name === 'TEL') put(`Phone${label}`, unslash(value.replace(/^tel:/i, '')))
    else if (name === 'EMAIL') put(`Email${label}`, unslash(value))
    else if (name === 'ADR') put(`Address${label}`, split(value).filter(Boolean).join(', '))
    else if (name === 'URL') put('Website', unslash(value))
    else if (name === 'BDAY') put('Birthday', value.replace(/^(\d{4})(\d\d)(\d\d).*$/, '$1-$2-$3'))
    else if (name === 'NOTE') put('Note', unslash(value))
  }
  if (!people.length) throw new Error('There are no contacts in this file.')
  const used = order.filter((k) => people.some((p) => p.has(k)))
  return [used, ...people.map((p) => used.map((k) => p.get(k) || (k === 'Name' ? [p.get('First name'), p.get('Last name')].filter(Boolean).join(' ') : '') || null))]
}

export function rowsToVcf(rows: Cell[][]): string {
  const esc = (s: string) => s.replace(/([\\,;])/g, '\\$1').replace(/\n/g, '\\n')
  const cards = toRecords(rows).map((r) => {
    const all = Object.entries(r).map(([k, v]) => [k.trim(), v == null ? '' : String(v).trim()] as const).filter(([, v]) => v)
    const find = (test: RegExp) => all.find(([k]) => test.test(k))?.[1] ?? ''
    const first = find(/^(first|given)[ _-]?name$|^(first|given)$/i)
    const last = find(/^(last|family)[ _-]?name$|^(last|surname|family)$/i)
    const full = find(/^(full[ _-]?|display[ _-]?)?name$/i) || [first, last].filter(Boolean).join(' ') || find(/company|organi[sz]ation/i) || find(/mail/i) || find(/phone|mobile|tel/i)
    if (!full) return ''
    const guess = !first && !last ? full.split(' ') : []
    const lines = ['BEGIN:VCARD', 'VERSION:3.0', `N:${esc(last || (guess.length > 1 ? guess.at(-1)! : ''))};${esc(first || (guess.length > 1 ? guess.slice(0, -1).join(' ') : guess[0] ?? ''))};;;`, `FN:${esc(full)}`]
    for (const [k, v] of all) {
      const type = /mobile|cell/i.test(k) ? ';TYPE=CELL' : /work|business|office/i.test(k) ? ';TYPE=WORK' : /home/i.test(k) ? ';TYPE=HOME' : ''
      if (/mail/i.test(k)) lines.push(`EMAIL${type}:${esc(v)}`)
      else if (/phone|mobile|cell|^tel/i.test(k)) lines.push(`TEL${type}:${v}`)
      else if (/address|street/i.test(k)) lines.push(`ADR${type}:;;${esc(v)};;;;`)
      else if (/company|organi[sz]ation|employer/i.test(k)) lines.push(`ORG:${esc(v)}`)
      else if (/^(job[ _-]?)?title$|role|position/i.test(k)) lines.push(`TITLE:${esc(v)}`)
      else if (/web|url|site/i.test(k)) lines.push(`URL:${v}`)
      else if (/birth|bday/i.test(k)) lines.push(`BDAY:${v}`)
      else if (/note|comment/i.test(k)) lines.push(`NOTE:${esc(v)}`)
    }
    return [...lines, 'END:VCARD'].join('\r\n')
  }).filter(Boolean)
  if (!cards.length) throw new Error('No contacts were found. The first row needs column names such as Name, Phone and Email.')
  return `${cards.join('\r\n')}\r\n`
}

const when = (value: string) => value.replace(/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)(Z)?)?$/, (_, y, m, d, h, min, _s, z) => `${y}-${m}-${d}${h ? ` ${h}:${min}${z ? ' UTC' : ''}` : ''}`)
export function icsToRows(text: string): Cell[][] {
  const names: [string, string][] = [['DTSTART', 'Start'], ['DTEND', 'End'], ['SUMMARY', 'Title'], ['LOCATION', 'Place'], ['DESCRIPTION', 'Details'], ['ORGANIZER', 'Organizer'], ['RRULE', 'Repeats'], ['STATUS', 'Status'], ['URL', 'Link']]
  const events: Map<string, string>[] = []
  let now: Map<string, string> | null = null
  let depth = 0
  for (const { name, value } of entries(text)) {
    if (name === 'BEGIN') {
      if (/^V(EVENT|TODO)$/i.test(value)) events.push((now = new Map()))
      else if (now) depth++
    } else if (name === 'END') {
      if (/^V(EVENT|TODO)$/i.test(value)) now = null
      else if (now) depth--
    } else if (now && !depth) now.set(name === 'DUE' ? 'DTEND' : name, /^(DT|DUE)/.test(name) ? when(value) : unslash(value.replace(/^mailto:/i, '')))
  }
  if (!events.length) throw new Error('There are no events in this file.')
  const used = names.filter(([k]) => events.some((e) => e.get(k)))
  return [used.map(([, n]) => n), ...events.sort((a, b) => (a.get('DTSTART') ?? '').localeCompare(b.get('DTSTART') ?? '')).map((e) => used.map(([k]) => e.get(k) ?? null))]
}
export { parseCsv }

/* Fonts: WOFF and WOFF2 are packed forms of TTF and OTF, so nothing in the font changes. */
export async function convertFont(file: Blob, to: string): Promise<{ data: Uint8Array<ArrayBuffer>; to: string }> {
  let font = new Uint8Array(await file.arrayBuffer())
  const magic = String.fromCharCode(...font.subarray(0, 4))
  const wrong = new Error('This is not a readable font file.')
  if (magic === 'wOF2') {
    font = await inBackground(font, 'plain')
  } else if (magic === 'wOFF') font = await unwoff(font)
  else if (magic === 'ttcf') throw new Error('This file holds a whole font family (TTC). Only single fonts can be converted.')
  else if (!/^(\0\x01\0\0|OTTO|true)$/.test(magic)) throw wrong
  const plain = String.fromCharCode(...font.subarray(0, 4)) === 'OTTO' ? 'otf' : 'ttf'
  if (to === 'woff2') return { data: await inBackground(font, 'woff2'), to }
  if (to === 'woff') return { data: await woff(font), to }
  // A font with TrueType curves may carry either ending. One with PostScript curves has to be OTF.
  return { data: font, to: plain === 'otf' ? 'otf' : to }
}

async function inBackground(font: Uint8Array, to: 'woff2' | 'plain'): Promise<Uint8Array<ArrayBuffer>> {
  const [{ default: FontWorker }, { Remote }] = await Promise.all([import('./font.worker?worker'), import('./engines')])
  const remote = new Remote(() => new FontWorker(), async () => {})
  try {
    return (await remote.run<{ data: Uint8Array<ArrayBuffer> }>({ font, to })).data
  } finally {
    remote.stop()
  }
}

async function woff(font: Uint8Array): Promise<Uint8Array<ArrayBuffer>> {
  const { zlibSync } = await import('fflate')
  const d = new DataView(font.buffer, font.byteOffset)
  const n = d.getUint16(4)
  const tables = Array.from({ length: n }, (_, i) => {
    const at = 12 + i * 16
    const [tag, sum, offset, length] = [0, 4, 8, 12].map((k) => d.getUint32(at + k))
    const raw = font.subarray(offset, offset + length)
    const packed = zlibSync(raw, { level: 9 })
    return { tag, sum, length, data: packed.length < length ? packed : raw }
  })
  let at = 44 + n * 20
  const pad = (x: number) => (x + 3) & ~3
  const out = new Uint8Array(tables.reduce((s, t) => s + pad(t.data.length), at))
  const o = new DataView(out.buffer)
  o.setUint32(0, 0x774f4646)
  o.setUint32(4, d.getUint32(0))
  o.setUint32(8, out.length)
  o.setUint16(12, n)
  o.setUint32(16, tables.reduce((s, t) => s + pad(t.length), 12 + n * 16))
  o.setUint16(20, 1)
  tables.forEach((t, i) => {
    ;[t.tag, at, t.data.length, t.length, t.sum].forEach((v, k) => o.setUint32(44 + i * 20 + k * 4, v))
    out.set(t.data, at)
    at += pad(t.data.length)
  })
  return out
}

async function unwoff(font: Uint8Array): Promise<Uint8Array<ArrayBuffer>> {
  const { unzlibSync } = await import('fflate')
  const d = new DataView(font.buffer, font.byteOffset)
  const n = d.getUint16(12)
  const out = new Uint8Array(d.getUint32(16))
  const o = new DataView(out.buffer)
  o.setUint32(0, d.getUint32(4))
  o.setUint16(4, n)
  const log = Math.floor(Math.log2(n))
  o.setUint16(6, 16 << log)
  o.setUint16(8, log)
  o.setUint16(10, n * 16 - (16 << log))
  let at = 12 + n * 16
  for (let i = 0; i < n; i++) {
    const [tag, offset, packed, length, sum] = [0, 4, 8, 12, 16].map((k) => d.getUint32(44 + i * 20 + k))
    const raw = font.subarray(offset, offset + packed)
    ;[tag, sum, at, length].forEach((v, k) => o.setUint32(12 + i * 16 + k * 4, v))
    out.set(packed < length ? unzlibSync(raw) : raw, at)
    at += (length + 3) & ~3
  }
  return out
}
