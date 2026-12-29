/* Which engine a conversion needs. Kept apart from the engines, so a page can ask without loading them. */
import { formatById } from '../../data/formats'

const readsAlone = new Set(['docx', 'html', 'md', 'txt', 'py', 'epub', 'mobi', 'azw3', 'fb2', 'eml', 'msg', 'ipynb', 'xlsx', 'csv', 'tsv', 'dbf', 'vcf', 'ics', 'pdf'])
const writesAlone = new Set(['html', 'md', 'txt', 'py', 'epub', 'xlsx', 'csv', 'tsv', 'json', 'jsonl', 'yaml', 'xml', 'vcf'])

/** True when LibreOffice does the work, which needs threads and so an isolated page. */
export function needsOffice(from: string, to: string): boolean {
  if (to === 'zip') return false
  const group = formatById.get(from)?.group
  if (from === 'cbz') return false
  if (from === 'emf' || (from === 'svg' && to === 'pdf')) return true
  if (group === 'pdf') return /^(doc|odt|rtf|ppt|odp|ods|xls)$/.test(to)
  if (group === 'subtitles') return to === 'docx' || to === 'pdf'
  if (group === 'data') return false
  if (!group || !/^(document|slides|sheet|ebook|mail|contacts)$/.test(group)) return false
  return !(readsAlone.has(from) && writesAlone.has(to))
}

/** What the first conversion of a kind downloads. Later ones use the copy kept in the browser. */
export function firstDownload(from: string, to: string): string | null {
  const a = formatById.get(from)?.group
  const b = formatById.get(to)?.group
  if (needsOffice(from, to)) return '78 MB'
  if (to === 'zip' && a !== 'archive') return null
  if (a === 'video' || a === 'audio' || b === 'video') return '12 MB'
  if (a === 'archive') return '1 MB'
  if (b === 'image' && (a === 'image' || (a === 'pdf' && !/^(jpg|png)$/.test(to)))) return '6 MB'
  return null
}

const engineFor = (from: string, to: string) => (({ '78 MB': 'office', '12 MB': 'ffmpeg', '1 MB': 'sevenzip', '6 MB': 'magick' }) as Record<string, string>)[firstDownload(from, to) ?? '']
/** True when nothing has to be fetched, because this browser kept the engine from an earlier visit. */
export async function cached(from: string, to: string): Promise<boolean> {
  const engine = engineFor(from, to)
  if (!engine || !('caches' in self)) return !engine
  try {
    return (await (await caches.open('ata-runtime-1')).keys()).some((r) => r.url.includes(`/vendor/${engine}-`))
  } catch {
    return false
  }
}
