import type { Progress } from '../../types'
import { stem } from '../format'
import { readText } from './data'

/* Everything made of words passes through clean HTML with its pictures inside. */
export interface Pages {
  title: string
  html: string
  /** The author's own style sheet, where the source had one. */
  css?: string
  author?: string
  lang?: string
}

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const base64 = (bytes: Uint8Array) => {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}
const types: Record<string, string> = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', bmp: 'image/bmp', avif: 'image/avif' }
const typeOf = (name: string) => types[name.split('.').pop()!.toLowerCase()] ?? 'application/octet-stream'

/** Takes out what a page could run or fetch: scripts, frames, forms, event handlers and pictures from other sites. */
export function tidy(html: string, keepRemote = false): string {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  doc.querySelectorAll('script, iframe, object, embed, link, meta, base, noscript, form input, form button').forEach((e) => e.remove())
  for (const el of doc.querySelectorAll('*')) {
    for (const { name, value } of [...el.attributes]) {
      if (/^on/i.test(name) || (/^(href|src|xlink:href|action)$/i.test(name) && /^\s*(javascript|vbscript):/i.test(value))) el.removeAttribute(name)
    }
  }
  if (!keepRemote) for (const img of doc.querySelectorAll('img')) if (!/^data:/i.test(img.getAttribute('src') ?? '')) img.replaceWith(doc.createTextNode(img.alt || ''))
  return doc.body.innerHTML
}

export const plainToHtml = (text: string) =>
  text
    .replace(/\r\n?/g, '\n')
    .split(/\n{2,}/)
    .map((p) => p.replace(/^\n+|\n+$/g, ''))
    .filter(Boolean)
    .map((p) => `<p>${escape(p).replace(/\n/g, '<br>').replace(/\t/g, '&emsp;').replace(/ {2}/g, ' &nbsp;')}</p>`)
    .join('\n')

async function fromEpub(file: File): Promise<Pages> {
  const { unzipSync, strFromU8 } = await import('fflate')
  let zip: Record<string, Uint8Array>
  try {
    zip = unzipSync(new Uint8Array(await file.arrayBuffer()))
  } catch {
    throw new Error(`“${file.name}” is not a readable EPUB file.`)
  }
  if (zip['META-INF/encryption.xml'] && /rights|adept|fairplay|lcp/i.test(strFromU8(zip['META-INF/encryption.xml'])) && Object.keys(zip).some((n) => /rights\.xml|license\.lcpl/.test(n))) throw new Error('This book is copy-protected, so it cannot be converted.')
  const xml = (path: string) => new DOMParser().parseFromString(strFromU8(zip[path] ?? new Uint8Array()), 'application/xml')
  const root = xml('META-INF/container.xml').querySelector('rootfile')?.getAttribute('full-path') ?? Object.keys(zip).find((n) => n.endsWith('.opf'))
  if (!root) throw new Error(`“${file.name}” has no contents list, so it cannot be read.`)
  const opf = xml(root)
  const resolve = (from: string, to: string) => decodeURIComponent(new URL(to, `x:///${from.split('/').map(encodeURIComponent).join('/')}`).pathname).replace(/^\//, '')
  const manifest = new Map([...opf.getElementsByTagName('*')].filter((e) => e.localName === 'item').map((i) => [i.getAttribute('id'), resolve(root, i.getAttribute('href') ?? '')]))
  const spine = [...opf.getElementsByTagName('*')].filter((e) => e.localName === 'itemref').map((r) => manifest.get(r.getAttribute('idref'))).filter((p): p is string => !!p && !!zip[p])
  const meta = (name: string) => [...opf.getElementsByTagName('*')].find((e) => e.localName === name)?.textContent?.trim()
  const parts: string[] = []
  const css = new Map<string, string>()
  for (const path of spine) {
    const text = strFromU8(zip[path])
    let doc = new DOMParser().parseFromString(text, 'application/xhtml+xml')
    if (doc.querySelector('parsererror')) doc = new DOMParser().parseFromString(text, 'text/html')
    const body = doc.querySelector('body')
    if (!body) continue
    for (const link of doc.querySelectorAll('link[rel~=stylesheet]')) {
      const at = resolve(path, link.getAttribute('href') ?? '')
      if (zip[at] && !css.has(at)) css.set(at, strFromU8(zip[at]))
    }
    for (const img of body.querySelectorAll('img, image')) {
      const src = img.getAttribute('src') ?? img.getAttribute('xlink:href') ?? img.getAttribute('href') ?? ''
      const at = resolve(path, src)
      const data = zip[at] ? `data:${typeOf(at)};base64,${base64(zip[at])}` : /^data:/.test(src) ? src : ''
      const plain = document.createElement('img')
      plain.src = data
      plain.alt = img.getAttribute('alt') ?? ''
      const old = img.localName === 'image' ? (img.closest('svg') ?? img) : img
      if (data) old.replaceWith(doc.importNode(plain, true))
      else old.remove()
    }
    // Links between chapters point inside the one page now.
    for (const a of body.querySelectorAll('a[href]')) {
      const href = a.getAttribute('href')!
      if (!/^[a-z]+:/i.test(href)) a.setAttribute('href', href.includes('#') ? `#${href.split('#')[1]}` : '#')
    }
    parts.push(tidy(body.innerHTML))
  }
  if (!parts.length) throw new Error(`“${file.name}” has no readable chapters.`)
  return { title: meta('title') || stem(file.name), author: meta('creator'), lang: meta('language'), html: parts.join('\n<hr class="chapter">\n'), css: [...css.values()].join('\n').replace(/@(import|font-face)[^;{]*(;|\{[^}]*\})/g, '').replace(/url\([^)]*\)/g, 'none') }
}

async function fromMobi(file: File): Promise<Pages> {
  const { initKf8File, initMobiFile } = await import('@lingo-reader/mobi-parser')
  const inline = async (html: string) => {
    const doc = new DOMParser().parseFromString(html, 'text/html')
    for (const img of doc.querySelectorAll('img')) {
      const src = img.getAttribute('src') ?? ''
      if (!src.startsWith('blob:')) continue
      const blob = await (await fetch(src)).blob()
      const bytes = new Uint8Array(await blob.arrayBuffer())
      const type = bytes[0] === 0x89 ? 'image/png' : bytes[0] === 0x47 ? 'image/gif' : 'image/jpeg'
      img.setAttribute('src', `data:${type};base64,${base64(bytes)}`)
    }
    for (const el of doc.querySelectorAll('[width],[height]')) if (el.tagName !== 'IMG') (el.removeAttribute('width'), el.removeAttribute('height'))
    // Links between the book's own pages have nowhere to go once the pages are one.
    for (const a of doc.querySelectorAll('a[href]')) if (!/^(https?|mailto):/i.test(a.getAttribute('href')!)) a.replaceWith(...a.childNodes)
    return tidy(doc.body.innerHTML)
  }
  let problem: unknown
  for (const open of [initKf8File, initMobiFile]) {
    try {
      const book = await open(file)
      const parts: string[] = []
      for (const { id } of book.getSpine()) {
        const chapter = book.loadChapter(id)
        if (chapter?.html) parts.push(await inline(chapter.html))
      }
      // The first picture has number 0, which the reader's own cover lookup misses.
      const { mobiFile } = book as unknown as { mobiFile?: { exth?: { coverOffset?: number[] | number }; loadResource(n: number): { raw: Uint8Array<ArrayBuffer> } } }
      const at = Number(mobiFile?.exth?.coverOffset ?? NaN)
      if (at >= 0 && at < 0xffffffff && !parts[0]?.includes('<img')) {
        const url = URL.createObjectURL(new Blob([mobiFile!.loadResource(at).raw]))
        parts.unshift(await inline(`<p><img src="${url}" alt="Cover"></p>`))
        URL.revokeObjectURL(url)
      }
      const { title, author } = book.getMetadata() as { title?: string; author?: string[] | string }
      book.destroy()
      if (parts.join('').replace(/<[^>]*>/g, '').trim() || parts.some((p) => p.includes('<img'))) return { title: title || stem(file.name), author: Array.isArray(author) ? author.join(', ') : author, html: parts.join('\n<hr class="chapter">\n') }
    } catch (e) {
      problem = e
    }
  }
  throw new Error(/encrypt|drm/i.test(String(problem)) ? 'This book is copy-protected, so it cannot be converted.' : `“${file.name}” is not a readable Kindle book. Newer KFX files, and books with copy protection, cannot be opened.`)
}

async function fromFb2(file: File): Promise<Pages> {
  let text = await readText(file)
  const declared = /encoding=["']([\w-]+)["']/i.exec(text.slice(0, 200))?.[1]
  if (declared && !/utf-?8/i.test(declared)) text = new TextDecoder(declared).decode(await file.arrayBuffer())
  const doc = new DOMParser().parseFromString(text, 'application/xml')
  if (doc.querySelector('parsererror') || !doc.querySelector('FictionBook')) throw new Error(`“${file.name}” is not a readable FB2 book.`)
  const images = new Map([...doc.querySelectorAll('binary')].map((b) => [b.id, `data:${b.getAttribute('content-type') ?? 'image/jpeg'};base64,${b.textContent!.replace(/\s/g, '')}`]))
  const names: Record<string, string> = { emphasis: 'em', strong: 'strong', strikethrough: 's', sup: 'sup', sub: 'sub', code: 'code', cite: 'blockquote', epigraph: 'blockquote', poem: 'div', stanza: 'p', table: 'table', tr: 'tr', td: 'td', th: 'th', p: 'p', 'text-author': 'p', subtitle: 'h4', annotation: 'div' }
  const walk = (node: Node, depth: number): string => {
    if (node.nodeType === Node.TEXT_NODE) return escape(node.textContent!)
    if (!(node instanceof Element)) return ''
    const inside = (d = depth) => [...node.childNodes].map((c) => walk(c, d)).join('')
    const name = node.localName
    if (name === 'section') return `${inside(depth + 1)}\n`
    if (name === 'title') return `<h${Math.min(4, depth)}>${[...node.children].map((c) => [...c.childNodes].map((n) => walk(n, depth)).join('')).join('<br>')}</h${Math.min(4, depth)}>\n`
    if (name === 'image') {
      const src = images.get((node.getAttributeNS('http://www.w3.org/1999/xlink', 'href') ?? '').slice(1))
      return src ? `<img src="${src}" alt="">` : ''
    }
    if (name === 'empty-line') return '<br>'
    if (name === 'v') return `${inside()}<br>`
    if (name === 'a') return inside()
    return names[name] ? `<${names[name]}>${inside()}</${names[name]}>\n` : inside()
  }
  const info = doc.querySelector('title-info')
  const cover = info?.querySelector('coverpage image')
  return {
    title: info?.querySelector('book-title')?.textContent?.trim() || stem(file.name),
    author: [...(info?.querySelectorAll('author') ?? [])].map((a) => ['first-name', 'middle-name', 'last-name'].map((n) => a.querySelector(n)?.textContent?.trim()).filter(Boolean).join(' ')).filter(Boolean).join(', ') || undefined,
    lang: info?.querySelector('lang')?.textContent?.trim(),
    html: (cover ? walk(cover, 1) : '') + [...doc.querySelectorAll('FictionBook > body')].map((b) => walk(b, 1)).join('\n<hr class="chapter">\n'),
  }
}

async function fromMail(file: File, from: string): Promise<Pages> {
  let head: [string, string][]
  let html = ''
  let text = ''
  let title = ''
  const files: string[] = []
  const inline = new Map<string, string>()
  if (from === 'eml') {
    const { default: PostalMime } = await import('postal-mime')
    const mail = await PostalMime.parse(await file.arrayBuffer())
    const who = (a?: { name?: string; address?: string }[] | { name?: string; address?: string }) => (a ? (Array.isArray(a) ? a : [a]).map((x) => (x.name && x.name !== x.address ? `${x.name} <${x.address}>` : (x.address ?? ''))).join(', ') : '')
    title = mail.subject ?? ''
    head = [['From', who(mail.from as never)], ['To', who(mail.to as never)], ['Cc', who(mail.cc as never)], ['Date', mail.date ? new Date(mail.date).toLocaleString() : '']]
    html = mail.html ?? ''
    text = mail.text ?? ''
    for (const a of mail.attachments) {
      const id = a.contentId?.replace(/^<|>$/g, '')
      if (id && a.mimeType.startsWith('image/')) inline.set(id, `data:${a.mimeType};base64,${base64(new Uint8Array(a.content as ArrayBuffer))}`)
      if (!id || !html.includes(id)) files.push(a.filename ?? 'attachment')
    }
  } else {
    const { default: MsgReader } = await import('@kenjiuno/msgreader')
    const Reader = ((MsgReader as unknown as { default?: typeof MsgReader }).default ?? MsgReader) as typeof MsgReader
    const reader = new Reader(await file.arrayBuffer())
    const m = reader.getFileData()
    if (m.error) throw new Error(`“${file.name}” is not a readable Outlook message.`)
    title = m.subject ?? ''
    const list = (type: string) => (m.recipients ?? []).filter((r) => (r.recipType ?? 'to') === type).map((r) => (r.name && r.email && r.name !== r.email ? `${r.name} <${r.smtpAddress ?? r.email}>` : (r.smtpAddress ?? r.email ?? r.name ?? ''))).join(', ')
    const when = m.messageDeliveryTime ?? m.clientSubmitTime
    head = [['From', [m.senderName, m.senderSmtpAddress ?? m.senderEmail].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).map((v, i) => (i ? `<${v}>` : v)).join(' ')], ['To', list('to')], ['Cc', list('cc')], ['Date', when ? new Date(when).toLocaleString() : '']]
    html = m.bodyHtml ?? ((m as { html?: Uint8Array }).html ? new TextDecoder().decode((m as { html?: Uint8Array }).html) : '')
    text = m.body ?? ''
    for (const a of m.attachments ?? []) {
      const id = a.pidContentId
      const name = a.fileName ?? a.name ?? 'attachment'
      if (id && /\.(png|jpe?g|gif|bmp|webp)$/i.test(name)) inline.set(id, `data:${typeOf(name)};base64,${base64(reader.getAttachment(a).content)}`)
      if (!id || !html.includes(id)) files.push(name)
    }
  }
  for (const [id, data] of inline) html = html.split(`cid:${id}`).join(data)
  if (files.length) head.push(['Attached', files.join(', ')])
  title ||= stem(file.name)
  const table = `<h2>${escape(title)}</h2>\n<table class="mail">${head.filter(([, v]) => v).map(([k, v]) => `<tr><td><b>${k}</b></td><td>${escape(v)}</td></tr>`).join('')}</table>\n<hr>\n`
  return { title, html: table + (html.trim() ? tidy(html) : plainToHtml(text)) }
}

async function fromNotebook(file: File): Promise<Pages> {
  const { marked } = await import('marked')
  let book: { cells?: { cell_type: string; source: string | string[]; outputs?: { text?: string | string[]; data?: Record<string, string | string[]>; traceback?: string[] }[] }[]; metadata?: { title?: string } }
  try {
    book = JSON.parse(await readText(file))
    if (!Array.isArray(book.cells)) throw new Error()
  } catch {
    throw new Error(`“${file.name}” is not a readable Jupyter notebook.`)
  }
  const join = (s?: string | string[]) => (Array.isArray(s) ? s.join('') : (s ?? ''))
  const parts = book.cells!.map((c) => {
    if (c.cell_type === 'markdown') return tidy(marked.parse(join(c.source), { async: false, gfm: true }))
    const out = (c.outputs ?? []).map((o) => {
      const d = o.data ?? {}
      const image = Object.keys(d).find((k) => /^image\/(png|jpeg)$/.test(k))
      if (image) return `<p><img src="data:${image};base64,${join(d[image]).replace(/\s/g, '')}" alt=""></p>`
      if (d['text/html']) return tidy(join(d['text/html']))
      // eslint-disable-next-line no-control-regex
      const text = join(o.text) || join(d['text/plain']) || (o.traceback ?? []).join('\n').replace(/\x1b\[[\d;]*m/g, '')
      return text ? `<pre class="out">${escape(text)}</pre>` : ''
    })
    return `${join(c.source).trim() ? `<pre><code>${escape(join(c.source))}</code></pre>` : ''}\n${out.join('\n')}`
  })
  return { title: book.metadata?.title || stem(file.name), html: parts.join('\n') }
}

/** Reads any word-like file as HTML. Office files need `office` to bring them to DOCX first. */
export async function readPages(file: File, from: string, office: (to: string) => Promise<Blob>): Promise<Pages> {
  const title = stem(file.name)
  switch (from) {
    case 'html': {
      const text = await readText(file)
      const doc = new DOMParser().parseFromString(text, 'text/html')
      return { title: doc.title.trim() || title, html: tidy(text), css: [...doc.querySelectorAll('style')].map((s) => s.textContent).join('\n'), lang: doc.documentElement.lang || undefined }
    }
    case 'md': {
      const { marked } = await import('marked')
      const text = (await readText(file)).replace(/^---\n[\s\S]*?\n---\n/, '')
      const html = tidy(marked.parse(text, { async: false, gfm: true }), true)
      return { title: /^#\s+(.+)$/m.exec(text)?.[1].replace(/[*_`]/g, '') ?? title, html }
    }
    case 'txt':
    case 'py':
      return { title, html: plainToHtml(await readText(file)) }
    case 'epub':
      return fromEpub(file)
    case 'mobi':
    case 'azw3':
      return fromMobi(file)
    case 'fb2':
      return fromFb2(file)
    case 'eml':
    case 'msg':
      return fromMail(file, from)
    case 'ipynb':
      return fromNotebook(file)
    default: {
      const docx = from === 'docx' || from === 'docm' || from === 'dotx' ? file : await office('docx')
      const { default: mammoth } = await import('mammoth')
      const { value } = await mammoth.convertToHtml({ arrayBuffer: await docx.arrayBuffer() }).catch(() => {
        throw new Error(`“${file.name}” could not be read. It may be damaged, or protected with a password.`)
      })
      return { title, html: value }
    }
  }
}

const look = `body{font:17px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#1d1d1f;max-width:46rem;margin:3rem auto;padding:0 1.25rem}h1,h2,h3,h4{line-height:1.25;margin:2em 0 .6em}h1:first-child,h2:first-child{margin-top:0}img{max-width:100%;height:auto}pre{background:#f4f4f6;padding:1em;overflow:auto;border-radius:6px;font-size:.85em}pre.out{background:none;border:1px solid #ddd}table{border-collapse:collapse;margin:1.2em 0}td,th{border:1px solid #ccc;padding:.4em .7em;text-align:left;vertical-align:top}td.n{text-align:right}th{background:#f4f4f6}table.mail td{border:0;padding:.1em .8em .1em 0}blockquote{margin:1em 0;padding-left:1em;border-left:3px solid #ccc;color:#555}hr{border:0;border-top:1px solid #ccc;margin:2.5em 0}`

/** A whole web page in one file. */
export const wholePage = ({ title, html, css, lang }: Pages, own = true) =>
  `<!DOCTYPE html>\n<html lang="${escape(lang || 'en')}">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>${escape(title)}</title>\n<style>${own && css ? css.replace(/<\//g, '<\\/') : look}</style>\n</head>\n<body>\n${html}\n</body>\n</html>\n`

export async function toMarkdownText({ html }: Pages): Promise<string> {
  const [{ default: Turndown }, { gfm }] = await Promise.all([import('turndown'), import('@truto/turndown-plugin-gfm')])
  const turn = new Turndown({ headingStyle: 'atx', codeBlockStyle: 'fenced', bulletListMarker: '-', hr: '---', emDelimiter: '*' })
  turn.use(gfm)
  // The plugin's own cells mark a bar twice, which ends the cell early.
  turn.addRule('cell', {
    filter: ['th', 'td'],
    replacement: (words, node) => {
      const first = ![...node.parentNode!.childNodes].slice(0, [...node.parentNode!.childNodes].indexOf(node as ChildNode)).some((n) => n.nodeType === 1)
      return `${first ? '| ' : ' '}${words.trim().replace(/\s*\n\s*/g, ' ').replace(/\\?\|/g, '\\|') || ' '} |${'  |'.repeat(Math.max(0, ((node as HTMLTableCellElement).colSpan || 1) - 1))}`
    },
  })
  // Tables without a heading row would stay as HTML, so the first row becomes one.
  const doc = new DOMParser().parseFromString(html, 'text/html')
  // A heading is bold as it is.
  for (const bold of doc.querySelectorAll(':is(h1, h2, h3, h4, h5, h6) :is(strong, b)')) bold.replaceWith(...bold.childNodes)
  for (const table of doc.querySelectorAll('table')) {
    const wide = Math.max(...[...table.rows].map((r) => [...r.cells].reduce((n, c) => n + c.colSpan, 0)))
    for (const row of table.rows) for (let n = [...row.cells].reduce((sum, c) => sum + c.colSpan, 0); n < wide; n++) row.append(doc.createElement('td'))
    table.querySelectorAll('p').forEach((p) => p.replaceWith(...p.childNodes, ...(p.nextSibling ? [doc.createElement('br')] : [])))
    const first = table.querySelector('tr')
    if (first && !table.querySelector('th')) for (const td of [...first.children]) {
      const th = doc.createElement('th')
      th.append(...td.childNodes)
      if ((td as HTMLTableCellElement).colSpan > 1) th.setAttribute('colspan', td.getAttribute('colspan')!)
      td.replaceWith(th)
    }
  }
  // Numbers typed by hand make a list too.
  return `${turn.turndown(doc.body.innerHTML).replace(/^(\s*)-\s{3}/gm, '$1- ').replace(/^(\d{1,3})\\\. /gm, '$1. ').trim()}\n`
}

export function toPlain({ html }: Pages): string {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const out: string[] = []
  const block = /^(P|DIV|H[1-6]|LI|TR|PRE|BLOCKQUOTE|UL|OL|TABLE|SECTION|ARTICLE|HEADER|FOOTER|HR|FIGURE|DT|DD)$/
  const walk = (node: Node, list?: { n: number }) => {
    if (node.nodeType === Node.TEXT_NODE) return void out.push((node.parentElement?.closest('pre') ? node.textContent! : node.textContent!.replace(/\s+/g, ' ')))
    if (!(node instanceof Element) || /^(SCRIPT|STYLE|HEAD)$/.test(node.tagName)) return
    if (node.tagName === 'BR') return void out.push('\n')
    if (node.tagName === 'TD' || node.tagName === 'TH') {
      if (node.previousElementSibling) out.push('\t')
      // Paragraphs and line breaks inside a cell stay apart, on one line.
      const inside = (n: Node): string => (n.nodeType === Node.TEXT_NODE ? n.textContent! : n.nodeName === 'BR' ? ' ' : `${block.test(n.nodeName) ? ' ' : ''}${[...n.childNodes].map(inside).join('')}`)
      out.push(inside(node).replace(/\s+/g, ' ').trim())
      return
    }
    const is = block.test(node.tagName)
    const tight = /^(LI|TR)$/.test(node.tagName)
    if (is) out.push(tight ? '\u0001' : '\u0002')
    if (node.tagName === 'LI') out.push(list ? `${list.n++}. ` : '• ')
    const inner = node.tagName === 'OL' ? { n: Number(node.getAttribute('start') ?? 1) } : undefined
    node.childNodes.forEach((c) => walk(c, node.tagName === 'OL' ? inner : node.tagName === 'UL' ? undefined : list))
    if (is) out.push(tight ? '\u0001' : '\u0002')
  }
  walk(doc.body)
  return `${out.join('').replace(/ *[\u0001\u0002][\s\u0001\u0002]*/g, (m) => (m.includes('\u0002') ? '\n\n' : '\n')).replace(/[ \t]+\n/g, '\n').trim()}\n`
}

const xhtml = (html: string) => {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  return new XMLSerializer().serializeToString(doc.body).replace(/^<body[^>]*>|<\/body>$/g, '')
}

/** Builds an EPUB 3 book, with a contents list for older readers too. */
export async function toEpub(pages: Pages): Promise<Blob> {
  const { zipSync, strToU8 } = await import('fflate')
  const { title, author, lang = 'en' } = pages
  const doc = new DOMParser().parseFromString(pages.html, 'text/html')
  // Books allow only today's tags and attributes, so what older files carry is renamed or dropped.
  const today: Record<string, string> = { FONT: 'span', BIG: 'span', TT: 'code', CENTER: 'div', STRIKE: 's', DIR: 'ul' }
  for (const el of doc.body.querySelectorAll('*')) {
    for (const { name } of [...el.attributes]) if (!/^(href|src|alt|title|id|class|colspan|rowspan|start|lang|dir|style)$/.test(name) && !(el.tagName === 'IMG' && /^(width|height)$/.test(name)) && !(el.closest('svg, math'))) el.removeAttribute(name)
    if (el.tagName === 'A' && !/^(https?|mailto|tel):/i.test(el.getAttribute('href') ?? '')) el.removeAttribute('href')
    const name = today[el.tagName]
    if (!name) continue
    const made = doc.createElement(name)
    made.append(...el.childNodes)
    el.replaceWith(made)
  }
  doc.body.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'))
  const files: Record<string, Uint8Array> = {}
  const images: { name: string; type: string }[] = []
  doc.querySelectorAll('img').forEach((img) => {
    const m = /^data:(image\/[\w+.-]+);base64,(.*)$/s.exec(img.getAttribute('src') ?? '')
    if (!m) return img.remove()
    const name = `images/${images.length + 1}.${m[1] === 'image/jpeg' ? 'jpg' : m[1] === 'image/svg+xml' ? 'svg' : m[1].split('/')[1]}`
    files[`OEBPS/${name}`] = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0))
    images.push({ name, type: m[1] })
    img.setAttribute('src', name)
    if (!img.alt) img.alt = ''
  })
  // A new chapter at every top heading, or where the source book began one.
  const top = doc.querySelectorAll('h1').length > 1 ? 'H1' : doc.querySelectorAll('h2').length > 1 ? 'H2' : 'H1'
  const chapters: { title: string; nodes: Node[] }[] = []
  const flat = (el: Element): Node[] => (el.children.length === 1 && el.childNodes.length <= 3 && /^(DIV|MAIN|ARTICLE|SECTION)$/.test(el.children[0].tagName) ? flat(el.children[0]) : [...el.childNodes])
  for (const node of flat(doc.body)) {
    const el = node instanceof Element ? node : null
    if (el?.classList.contains('chapter')) {
      chapters.push({ title: '', nodes: [] })
      continue
    }
    if (!chapters.length || (el?.tagName === top && chapters.at(-1)!.nodes.some((n) => n.textContent?.trim()))) chapters.push({ title: '', nodes: [] })
    chapters.at(-1)!.nodes.push(node)
  }
  const kept = chapters.filter((c) => c.nodes.some((n) => n.textContent?.trim() || (n instanceof Element && (n.tagName === 'IMG' || n.querySelector('img')))))
  if (!kept.length) throw new Error('There is nothing to put in the book.')
  const part = (body: string, name: string) => `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${escape(lang)}" lang="${escape(lang)}">\n<head><title>${escape(name)}</title><link rel="stylesheet" type="text/css" href="style.css"/></head>\n<body>${body}</body>\n</html>\n`
  kept.forEach((c, i) => {
    const box = document.createElement('div')
    box.append(...c.nodes)
    c.title = box.querySelector('h1, h2, h3')?.textContent?.replace(/\s+/g, ' ').trim().slice(0, 120) || (kept.length === 1 ? title : i ? `Part ${i + 1}` : title)
    files[`OEBPS/part${i + 1}.xhtml`] = strToU8(part(xhtml(box.innerHTML), c.title))
  })
  files['OEBPS/style.css'] = strToU8('body{line-height:1.5;margin:1em}img{max-width:100%}h1,h2,h3{line-height:1.25}table{border-collapse:collapse}td,th{border:1px solid #999;padding:.3em .5em;text-align:left}pre{white-space:pre-wrap;font-size:.85em}blockquote{margin:1em 0 1em 1em;font-style:italic}')
  files['OEBPS/nav.xhtml'] = strToU8(part(`<nav epub:type="toc"><h1>Contents</h1><ol>${kept.map((c, i) => `<li><a href="part${i + 1}.xhtml">${escape(c.title)}</a></li>`).join('')}</ol></nav>`, 'Contents'))
  const id = `urn:uuid:${crypto.randomUUID()}`
  files['OEBPS/toc.ncx'] = strToU8(`<?xml version="1.0" encoding="UTF-8"?>\n<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head><meta name="dtb:uid" content="${id}"/></head><docTitle><text>${escape(title)}</text></docTitle><navMap>${kept.map((c, i) => `<navPoint id="n${i + 1}" playOrder="${i + 1}"><navLabel><text>${escape(c.title)}</text></navLabel><content src="part${i + 1}.xhtml"/></navPoint>`).join('')}</navMap></ncx>`)
  files['OEBPS/book.opf'] = strToU8(
    `<?xml version="1.0" encoding="UTF-8"?>\n<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id" xml:lang="${escape(lang)}"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">${id}</dc:identifier><dc:title>${escape(title)}</dc:title><dc:language>${escape(lang)}</dc:language>${author ? `<dc:creator>${escape(author)}</dc:creator>` : ''}<meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d+/, '')}</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/><item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/><item id="css" href="style.css" media-type="text/css"/>${kept.map((_, i) => `<item id="p${i + 1}" href="part${i + 1}.xhtml" media-type="application/xhtml+xml"/>`).join('')}${images.map((m, i) => `<item id="i${i + 1}" href="${m.name}" media-type="${m.type}"/>`).join('')}</manifest><spine toc="ncx">${kept.map((_, i) => `<itemref idref="p${i + 1}"/>`).join('')}</spine></package>`,
  )
  const head = { mimetype: [strToU8('application/epub+zip'), { level: 0 }] as [Uint8Array, { level: 0 }], 'META-INF/container.xml': strToU8('<?xml version="1.0"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>') }
  return new Blob([zipSync({ ...head, ...files }) as Uint8Array<ArrayBuffer>], { type: 'application/epub+zip' })
}

export type { Progress }
