import { diffWordsWithSpace } from 'diff'
import type { Engine } from '../../types'
import { stem } from '../format'
import { openBytes, readLines } from '../pdfjs'

export interface PageDiff {
  page: number
  parts: { text: string; kind: 'same' | 'added' | 'removed' }[]
  changes: number
}

export function diffText(before: string, after: string): Omit<PageDiff, 'page'> {
  const parts = diffWordsWithSpace(before, after).map((d) => ({ text: d.value, kind: d.added ? ('added' as const) : d.removed ? ('removed' as const) : ('same' as const) }))
  let changes = 0
  parts.forEach((p, i) => {
    // A removal followed by an addition is one replacement.
    if (p.kind !== 'same' && p.text.trim() && !(p.kind === 'added' && parts[i - 1]?.kind === 'removed')) changes++
  })
  return { parts, changes }
}

export const compareReport: Engine = async ({ items: [a, b] }, progress) => {
  const [da, db] = await Promise.all([a, b].map(async (i) => openBytes(new Uint8Array(await i.file.arrayBuffer()), i.password)))
  const total = Math.max(da.numPages, db.numPages)
  const out = [`Before: ${a.name}`, `After: ${b.name}`, '']
  let all = 0
  for (let p = 0; p < total; p++) {
    progress(p / total, `Page ${p + 1} of ${total}`)
    const [ta, tb] = await Promise.all([da, db].map(async (d) => (p < d.numPages ? (await readLines(d, p)).map((l) => l.text).join('\n') : '')))
    const { parts, changes } = diffText(ta, tb)
    all += changes
    if (!changes) continue
    out.push(`Page ${p + 1}`)
    for (const part of parts) if (part.kind !== 'same' && part.text.trim()) out.push(`  ${part.kind === 'added' ? '+' : '-'} ${part.text.trim().replace(/\s+/g, ' ')}`)
    out.push('')
  }
  await Promise.all([da.loadingTask.destroy(), db.loadingTask.destroy()])
  if (!all) out.push('No differences in the text. Images and layout are not covered by this report.')
  const text = out.join('\n')
  return { outputs: [{ name: `${stem(a.name)} vs ${stem(b.name)}.txt`, blob: new Blob([text], { type: 'text/plain' }) }], text }
}
