import type { Engine, Output } from '../../types'
import type { Pages } from '../convert/docs'
import { stem } from '../format'

/** A PDF's words, headings, lists, tables and links in reading order, rebuilt the way PDF to Word does it. */
export async function pdfToPages(...[{ items, ...job }, progress]: Parameters<Engine>): Promise<{ pages: Pages; note?: string }> {
  const [{ pdfToWord }, { readPages }] = await Promise.all([import('./faithful'), import('../convert/docs')])
  const made = await pdfToWord({ ...job, items, options: { layout: 'flow' } }, progress)
  const title = stem(items[0].name)
  const pages = await readPages(new File([made.outputs[0].blob], `${title}.docx`), 'docx', () => Promise.reject(new Error('This PDF could not be read.')))
  const doc = new DOMParser().parseFromString(pages.html, 'text/html')
  // The largest heading in the file becomes the top one.
  const heads = [...doc.querySelectorAll('h1, h2, h3, h4, h5, h6')]
  const sizes = [...new Set(heads.map((h) => h.tagName))].sort()
  for (const h of heads) {
    const own = doc.createElement(`h${sizes.indexOf(h.tagName) + 1}`)
    own.append(...h.childNodes)
    h.replaceWith(own)
  }
  return { pages: { ...pages, title, html: doc.body.innerHTML }, note: made.note }
}

/** For results that hold no pictures. */
export const leftOut = 'Pages that hold only a picture were left out. Run OCR first to include their words.'

const rebuilt = (to: 'md' | 'txt'): Engine => async ({ items, ...job }, progress) => {
  const { toMarkdownText, toPlain } = await import('../convert/docs')
  const outputs: Output[] = []
  const all: string[] = []
  let left = false
  for (const [i, item] of items.entries()) {
    const { pages, note } = await pdfToPages({ ...job, items: [item] }, (f, l) => progress((i + f) / items.length, l))
    left ||= !!note
    const words = to === 'txt' ? toPlain(pages) : await toMarkdownText({ ...pages, html: pages.html.replace(/<img\b[^>]*>/g, '') })
    all.push(words.trim())
    outputs.push({ name: `${stem(item.name)}.${to}`, blob: new Blob([words], { type: to === 'md' ? 'text/markdown' : 'text/plain' }) })
  }
  const text = all.filter(Boolean).join('\n\n\n')
  if (!text) throw new Error('There is no text in this PDF. If it is a scan, run OCR first.')
  return { outputs, text, note: left ? leftOut : undefined }
}
export const pdfToMarkdown = rebuilt('md')
export const pdfToText = rebuilt('txt')
