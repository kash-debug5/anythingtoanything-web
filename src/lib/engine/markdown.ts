import type { Engine } from '../../types'
import { stem } from '../format'
import { readLines } from '../pdfjs'
import { eachPage, outline, rankHeadings, type Part } from './officeOut'

const bullet = /^[•◦▪‣]\s*/
const number = /^(\d{1,3})[.)]\s+/

export function toMarkdown(parts: Part[], links: string[] = []): string {
  const url = (n: string) => links[Number(n)].replace(/[()\s<>]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)
  const safe = (text: string) =>
    text
      .replace(/[\\*_`[\]<>|]/g, '\\$&')
      .replace(/^([#+-])(?=\s)/, '\\$1')
      .replace(/\ue000(\d+)\ue001(.*?)\ue002/g, (_, n: string, words: string) => `[${words}](${url(n)})`)
      .replace(/[\ue000-\ue002]/g, '')
  let list = false
  return parts
    .map((part) => {
      let text: string
      const before = list
      list = false
      if ('table' in part) {
        const [head, ...rows] = part.table.map((row) => `| ${row.map(safe).join(' | ')} |`)
        text = [head, `| ${part.table[0].map(() => '---').join(' | ')} |`, ...rows].join('\n')
      } else if (part.level) text = `${'#'.repeat(part.level)} ${safe(part.text)}`
      else if (bullet.test(part.text)) {
        list = true
        text = `- ${safe(part.text.replace(bullet, ''))}`
      } else if (number.test(part.text)) {
        list = true
        text = part.text.replace(number, '$1. ').replace(/^(\d+\. )(.*)$/s, (_, n: string, rest: string) => n + safe(rest))
      } else text = part.bold ? `**${safe(part.text)}**` : safe(part.text)
      return (before && list ? '\n' : '\n\n') + text
    })
    .join('')
    .trim()
}

export const pdfToMarkdown: Engine = async ({ items }, progress) => {
  const all: string[] = []
  let empty = 0
  const outputs = await eachPage(items, progress, async (item) => {
    const pages: { parts: Part[]; links: string[] }[] = []
    return {
      async page(doc, p) {
        const links: string[] = []
        const parts = outline(await readLines(doc, p, links))
        if (parts.length) pages.push({ parts, links })
        else empty++
      },
      async end() {
        rankHeadings(pages.map((p) => p.parts))
        const text = `${pages.map((p) => toMarkdown(p.parts, p.links)).join('\n\n')}\n`
        all.push(text)
        return { name: `${stem(item.name)}.md`, blob: new Blob([text], { type: 'text/markdown' }) }
      },
    }
  })
  const text = all.join('\n').trim()
  if (!text) throw new Error('There is no text in this PDF. If it is a scan, run OCR first.')
  return { outputs, text, note: empty ? `${empty === 1 ? 'One page has' : `${empty} pages have`} no text and ${empty === 1 ? 'was' : 'were'} left out. Run OCR first to include ${empty === 1 ? 'it' : 'them'}.` : undefined }
}
