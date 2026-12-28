import type { Engine } from '../../types'
import { stem } from '../format'
import { openBytes, readLines, toParagraphs } from '../pdfjs'

const common = new Set('a an and are as at be been but by can could did do does for from had has have he her his i if in into is it its may more most no not of on or our she should so some such than that the their them then there these they this those to was we were what when which who will with would you your also other about over only any all each how up out new one two'.split(' '))
const wordsOf = (s: string) => (s.toLowerCase().match(/\p{L}[\p{L}\p{N}'’-]+/gu) ?? []).filter((w) => w.length > 2 && !common.has(w))

/**
 * Picks key sentences by word weight: words the document keeps returning to count more.
 * Each pick lowers the weight of its words, so the summary does not repeat itself.
 */
export function keySentences(paragraphs: string[], howMany: number): string[] {
  const sentences = paragraphs
    .filter((p) => p.length > 40)
    .flatMap((p, para) => (p.match(/[^.!?]+(?:[.!?](?!\s|$)[^.!?]*)*[.!?]+["”’)]*(?=\s|$)/g) ?? []).map((text, i) => ({ text: text.trim(), para, first: i === 0 })))
    .filter((s) => s.text.length > 30 && s.text.length < 420)
  const weight = new Map<string, number>()
  for (const s of sentences) for (const w of wordsOf(s.text)) weight.set(w, (weight.get(w) ?? 0) + 1)
  const pool = sentences.map((s, order) => ({ ...s, order, words: [...new Set(wordsOf(s.text))] })).filter((s) => s.words.length > 3)
  const picked: typeof pool = []
  while (picked.length < howMany && pool.length) {
    const score = (s: (typeof pool)[number]) => (s.words.reduce((n, w) => n + Math.log1p(weight.get(w) ?? 0), 0) / Math.sqrt(s.words.length + 4)) * (s.para === 0 ? 1.15 : 1) * (s.first ? 1.1 : 1)
    let best = 0
    for (let i = 1; i < pool.length; i++) if (score(pool[i]) > score(pool[best])) best = i
    const [s] = pool.splice(best, 1)
    picked.push(s)
    for (const w of s.words) weight.set(w, (weight.get(w) ?? 0) * 0.35)
  }
  return picked.sort((a, b) => a.order - b.order).map((s) => s.text)
}

export const summarize: Engine = async ({ items: [item], options }, progress) => {
  const doc = await openBytes(new Uint8Array(await item.file.arrayBuffer()), item.password)
  const paragraphs: string[] = []
  for (let p = 0; p < doc.numPages; p++) {
    progress(p / doc.numPages, `Page ${p + 1} of ${doc.numPages}`)
    paragraphs.push(...toParagraphs(await readLines(doc, p)).map((x) => x.text))
  }
  await doc.loadingTask.destroy()
  if (!paragraphs.length) throw new Error('There is no text to summarize. If this is a scan, run OCR first.')
  const picks = keySentences(paragraphs, Number(options.length))
  if (!picks.length) throw new Error('This PDF has no full sentences to choose from. Tables and lists cannot be summarized this way.')
  const text = picks.map((s) => `• ${s}`).join('\n\n')
  return { outputs: [{ name: `${stem(item.name)}-key-points.txt`, blob: new Blob([text], { type: 'text/plain' }) }], text, note: 'These sentences are quoted word for word. Read the full document before relying on them.' }
}

/** Interface preview only. To make it real, call a translation service here and return its file as an output. */
export const translate: Engine = async (_, progress) => {
  for (let i = 0; i < 12; i++) {
    progress(i / 12, 'Simulated, nothing is being translated')
    await new Promise((r) => setTimeout(r, 110))
  }
  return { outputs: [], note: 'Nothing was translated and no file was made, because no translation service is connected to this copy of ATA.' }
}
