import { formatById, groupOf } from './formats'
import type { Tool } from './tools'

/** Paper colours of the best-known formats. The rest take the colour of their group. */
const own: Record<string, string> = {
  pdf: '--pink', docx: '--sky', xlsx: '--mint', pptx: '--tangerine', jpg: '--canary', png: '--aqua', webp: '--mint', heic: '--lilac', gif: '--pink', svg: '--tangerine', avif: '--sky', tiff: '--buff',
  txt: '--lilac', md: '--aqua', html: '--buff', pdfa: '--buff', paper: '--aqua', csv: '--canary', json: '--lilac', epub: '--buff', mobi: '--tangerine',
  mp4: '--lilac', mov: '--sky', mkv: '--mint', webm: '--tangerine', avi: '--buff', mp3: '--canary', wav: '--aqua', m4a: '--pink', flac: '--mint', ogg: '--sky',
  zip: '--buff', rar: '--pink', '7z': '--aqua', srt: '--lilac', vtt: '--canary', ttf: '--pink', woff2: '--mint',
}
const stocks = ['--pink', '--sky', '--mint', '--tangerine', '--canary', '--lilac', '--aqua', '--buff']
const nameOf = (id: string) => own[id] ?? /--\w+/.exec(groupOf.get(formatById.get(id)?.group ?? 'other')!.stock)![0]

export const stockFor = (id: string) => `var(${nameOf(id)})`
/** Two colours for two formats, never the same one twice. */
export function stocksFor(from: string, to: string): [from: string, to: string] {
  const [a, b] = [nameOf(from), nameOf(to)]
  return [`var(${a})`, `var(${a === b ? stocks[(stocks.indexOf(a) + 3) % stocks.length] : b})`]
}

const glyphStock: Record<string, string> = { W: 'docx', X: 'xlsx', P: 'pptx', JPG: 'jpg', TXT: 'txt', MD: 'md', HTML: 'html', 'PDF/A': 'pdfa' }

const categoryStock: Record<Tool['category'], string> = {
  organize: 'var(--pink)',
  optimize: 'var(--mint)',
  'to-pdf': 'var(--sky)',
  'from-pdf': 'var(--sky)',
  edit: 'var(--lilac)',
  security: 'var(--aqua)',
  insights: 'var(--canary)',
}

/** The paper colour that identifies a tool everywhere in the app. */
export const stockOf = (tool: Tool) => tool.stock ?? (glyphStock[tool.glyph] ? stockFor(glyphStock[tool.glyph]) : categoryStock[tool.category])
