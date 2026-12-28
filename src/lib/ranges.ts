/** Reads "1-3, 7, 9-" into sorted, unique page indexes (from 0). Ignores anything it cannot read. */
export function parsePages(text: string, count: number): number[] {
  const found = new Set<number>()
  for (const part of text.split(/[,;\s]+/)) {
    const m = /^(\d+)?(?:(-)(\d+)?)?$/.exec(part)
    if (!m || (!m[1] && !m[3])) continue
    let from = m[1] ? Number(m[1]) : 1
    let to = m[2] ? (m[3] ? Number(m[3]) : count) : from
    if (from > to) [from, to] = [to, from]
    for (let n = Math.max(1, from); n <= Math.min(count, to); n++) found.add(n - 1)
  }
  return [...found].sort((a, b) => a - b)
}

/** The reverse: indexes (from 0) to "1-3, 7". */
export function formatPages(indexes: Iterable<number>): string {
  const sorted = [...new Set(indexes)].sort((a, b) => a - b)
  const parts: string[] = []
  for (let i = 0; i < sorted.length; i++) {
    const start = sorted[i]
    while (sorted[i + 1] === sorted[i] + 1) i++
    parts.push(start === sorted[i] ? `${start + 1}` : `${start + 1}-${sorted[i] + 1}`)
  }
  return parts.join(', ')
}

/** Splits n pages into runs of a fixed size. */
export const chunks = (count: number, size: number) =>
  Array.from({ length: Math.ceil(count / Math.max(1, size)) }, (_, i) => ({ from: i * size + 1, to: Math.min(count, (i + 1) * size) }))

export const rangeIndexes = (r: { from: number; to: number }, count: number) => parsePages(`${r.from}-${r.to}`, count)
