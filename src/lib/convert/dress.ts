/* The Office engine knows little CSS. This lays a web page out in a sealed frame, then writes what the browser
   worked out (colours, boxes, columns, sizes) in the plain terms that the engine does know. */

const clear = /^(transparent|rgba\(.*, 0\))$/
const pt = (px: string | number) => `${Math.round(parseFloat(String(px)) * 7.5) / 10}pt`
const hex = (color: string, under = '#ffffff') => {
  const [r, g, b, a = 1] = (/\(([^)]+)\)/.exec(color)?.[1] ?? '0,0,0').split(/[,/ ]+/).filter(Boolean).map(Number)
  const back = [1, 3, 5].map((i) => parseInt(under.slice(i, i + 2), 16))
  return `#${[r, g, b].map((v, i) => Math.round(v * a + back[i] * (1 - a)).toString(16).padStart(2, '0')).join('')}`
}

/** `wide` is the room between the page's margins, in CSS pixels. */
export async function dress(html: string, css: string, wide = 642): Promise<{ html: string; ground: string }> {
  const frame = document.createElement('iframe')
  // Scripts stay off, and nothing can be fetched from anywhere.
  frame.setAttribute('sandbox', 'allow-same-origin')
  frame.style.cssText = `position:fixed;left:-9999px;top:0;width:${wide}px;height:900px;border:0;visibility:hidden`
  frame.srcdoc = `<!DOCTYPE html><html><head><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:"><style>body{margin-top:0pt;margin-bottom:0pt;font:11pt/1.3 Carlito,Calibri,sans-serif;color:#1d1d1f}img,svg{max-width:100%}table{border-collapse:collapse}td,th{border:1px solid #b9bccb;padding:4px 7px}pre,code,kbd,samp{font-family:"Liberation Mono",monospace;font-size:9pt}pre{white-space:pre-wrap}table.mail td{border:0;padding:1px 6px 1px 0}</style><style>${css.replace(/<\//g, '<\\/')}</style><style>html,body{width:auto!important;max-width:none!important}body{margin:0!important}</style></head><body>${html}</body></html>`
  document.body.append(frame)
  try {
    await new Promise((done, fail) => ((frame.onload = done), setTimeout(() => fail(new Error('The page took too long to lay out.')), 20_000)))
    const doc = frame.contentDocument!
    const style = (el: Element) => frame.contentWindow!.getComputedStyle(el)
    await Promise.all([...doc.images].map((i) => i.decode().catch(() => {})))
    const bodyStyle = style(doc.body)
    const page = [bodyStyle.backgroundColor, style(doc.documentElement).backgroundColor].find((c) => !clear.test(c))
    const ground = page ? hex(page) : '#ffffff'

    const write = async (node: Node, under: string, inherited: CSSStyleDeclaration, column = false): Promise<string> => {
      if (node.nodeType === 3) return (node.textContent ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
      if (node.nodeType !== 1) return ''
      const el = node as HTMLElement
      const tag = el.tagName.toLowerCase()
      const s = style(el)
      if (s.display === 'none' || s.visibility === 'hidden' || /^(style|script|template|title|head)$/.test(tag)) return ''
      const rect = el.getBoundingClientRect()
      if (tag === 'br' || tag === 'hr') return `<${tag}>`
      if (tag === 'img') return rect.width ? `<img src="${(el as HTMLImageElement).src}" width="${Math.round(Math.min(wide, rect.width))}" height="${Math.round((rect.height * Math.min(wide, rect.width)) / rect.width)}" alt="${el.getAttribute('alt')?.replace(/"/g, '&quot;') ?? ''}">` : ''
      if (tag === 'svg') return picture(el as unknown as SVGSVGElement, rect)
      if (/^(input|textarea|select)$/.test(tag)) return ((el as HTMLInputElement).value || el.getAttribute('placeholder') || '').replace(/</g, '&lt;')
      const own = clear.test(s.backgroundColor) ? '' : hex(s.backgroundColor, under)
      const ground = own || under
      const inside = async () => (await Promise.all([...el.childNodes].map((n) => write(n, ground, s)))).join('')

      const say: string[] = []
      const tell = (name: string, value: string) => say.push(`${name}:${value.replace(/"/g, "'")}`)
      const block = !/^(inline|contents|ruby)/.test(s.display)
      if (block || s.color !== inherited.color) tell('color', hex(s.color, ground))
      if (block || s.fontSize !== inherited.fontSize) tell('font-size', pt(s.fontSize))
      if (block || s.fontFamily !== inherited.fontFamily) tell('font-family', s.fontFamily)
      if (+s.fontWeight >= 600 !== +inherited.fontWeight >= 600 || /^h\d$|^th$/.test(tag)) tell('font-weight', +s.fontWeight >= 600 ? 'bold' : 'normal')
      if (s.fontStyle !== inherited.fontStyle) tell('font-style', s.fontStyle)
      if (/underline|line-through/.test(s.textDecorationLine)) tell('text-decoration', s.textDecorationLine)
      if (s.textTransform !== 'none' && s.textTransform !== inherited.textTransform) tell('text-transform', s.textTransform)
      if (s.verticalAlign === 'super' || s.verticalAlign === 'sub') return `<${s.verticalAlign === 'super' ? 'sup' : 'sub'}>${await inside()}</${s.verticalAlign === 'super' ? 'sup' : 'sub'}>`

      if (!block) {
        if (own) tell('background-color', own)
        const link = tag === 'a' && /^(https?|mailto|tel):/i.test(el.getAttribute('href') ?? '') ? ` href="${el.getAttribute('href')!.replace(/"/g, '%22')}"` : ''
        const name = link ? 'a' : 'span'
        // A coloured label keeps a little room at its sides.
        const room = own && parseFloat(s.paddingLeft) > 2 ? '&nbsp;' : ''
        const body = await inside()
        return say.length || link ? `<${name}${link} style="${say.join(';')}">${room}${body}${room}</${name}>` : body
      }

      // The engine drops padding where there is no border, so a box without one gets a border in its own colour.
      const lines = ['Top', 'Right', 'Bottom', 'Left'].map((k) => (s[`border${k}Style` as 'borderTopStyle'] === 'none' ? 0 : parseFloat(s[`border${k}Width` as 'borderTopWidth'])))
      const line = (k: 'Top' | 'Right' | 'Bottom' | 'Left', w: number) => `border-${k.toLowerCase()}:${!w && parseFloat(s[`padding${k}`]) ? `0.5pt solid ${ground}` : w ? `${pt(Math.max(1, w))} solid ${hex(s[`border${k}Color` as 'borderTopColor'], ground)}` : 'none'}`
      const edges = () => (['Top', 'Right', 'Bottom', 'Left'] as const).map((k, i) => line(k, lines[i])).join(';')
      const pads = () => (['Top', 'Right', 'Bottom', 'Left'] as const).map((k) => `padding-${k.toLowerCase()}:${pt(s[`padding${k}`])}`).join(';')
      const align = s.textAlign === 'start' ? (s.direction === 'rtl' ? 'right' : 'left') : s.textAlign === 'end' ? 'right' : s.textAlign.replace('-webkit-', '')

      if (tag === 'table') {
        const columns = rect.width ? ` width="${Math.min(100, Math.round((rect.width / Math.max(1, el.parentElement!.clientWidth)) * 116) + 2)}%"` : '' // a little wider, as letters differ between fonts
        return `<table cellspacing="0" cellpadding="0"${columns}${own ? ` bgcolor="${own}"` : ''}>${await inside()}</table>${gap(s)}`
      }
      if (/^(thead|tbody|tfoot|caption)$/.test(tag)) return `<${tag}>${await inside()}</${tag}>`
      if (tag === 'tr') return `<tr${own ? ` bgcolor="${own}"` : ''}>${(await Promise.all([...el.children].map((n) => write(n, ground, s)))).join('')}</tr>`
      if (tag === 'td' || tag === 'th') {
        const span = ['colspan', 'rowspan'].map((k) => (el.getAttribute(k) ? ` ${k}="${parseInt(el.getAttribute(k)!) || 1}"` : '')).join('')
        const share = Math.round((rect.width / Math.max(1, el.closest('table')!.getBoundingClientRect().width)) * 100)
        return `<td${span} width="${share}%" align="${align}" valign="${s.verticalAlign === 'middle' ? 'middle' : s.verticalAlign === 'bottom' ? 'bottom' : 'top'}"${ground !== under || own ? ` bgcolor="${ground}"` : ''} style="${edges()};${pads()}">${para(await inside(), `${say.join(';')};margin-top:0pt;margin-bottom:0pt;text-align:${align}`)}</td>`
      }

      if (tag === 'ul' || tag === 'ol') return `<${tag}${el.getAttribute('start') ? ` start="${parseInt(el.getAttribute('start')!)}"` : ''}>${await inside()}</${tag}>`
      if (tag === 'li') return `<li style="${say.join(';')};text-align:${align}">${await inside()}</li>`

      // Things that stand side by side go in a table without lines.
      const kids = [...el.children].filter((c) => style(c).display !== 'none' && !/^(absolute|fixed)$/.test(style(c).position) && c.getBoundingClientRect().width > 1)
      const text = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim())
      let body: string
      if (!text && kids.length > 1 && !kids.every((c) => /^inline/.test(style(c).display) && !/flex|grid/.test(s.display)) && sideBySide(kids)) {
        const rows: Element[][] = []
        for (const kid of kids) {
          const r = kid.getBoundingClientRect()
          const row = rows.at(-1)
          const last = row?.at(-1)?.getBoundingClientRect()
          if (row && last && r.top < last.bottom - 2 && r.left >= last.right - 2) row.push(kid)
          else rows.push([kid])
        }
        const all = Math.max(1, rect.width)
        body = (
          await Promise.all(
            rows.map(async (row) => {
              const boxes = row.map((k) => k.getBoundingClientRect())
              const share = (w: number) => Math.max(1, Math.round((w / all) * 100))
              const cells = await Promise.all(
                row.map(async (kid, i) => {
                  const space = i ? boxes[i].left - boxes[i - 1].right : boxes[0].left - rect.left
                  const until = i + 1 < row.length ? boxes[i].right : Math.max(boxes[i].right, Math.min(rect.right, boxes[i].right + 1))
                  const k = style(kid)
                  // A box in a column colours the column itself.
                  const box = await write(kid, ground, s, true)
                  return `${space > 2 ? `<td width="${share(space)}%" style="border:none;padding:0"><p style="margin-top:0pt;margin-bottom:0pt;font-size:2pt"><br></p></td>` : ''}<td valign="${/center/.test(s.alignItems) ? 'middle' : 'top'}" width="${share(until - boxes[i].left)}%" align="${k.textAlign === 'center' ? 'center' : 'left'}" ${box.startsWith('<td-') ? box.slice(4) : `style="border:none;padding:0">${box}`}</td>`
                }),
              )
              const rest = rect.right - boxes.at(-1)!.right
              return `<table border="0" cellspacing="0" cellpadding="0" width="100%"><tr>${cells.join('')}${rest > 8 ? `<td width="${share(rest)}%" style="border:none;padding:0"><p style="margin-top:0pt;margin-bottom:0pt;font-size:2pt"><br></p></td>` : ''}</tr></table>`
            }),
          )
        ).join('')
      } else body = await inside()

      if (own || lines.some(Boolean)) {
        const content = async () => (hasBlocks(el, style) ? body : para(body, `${say.join(';')};margin-top:0pt;margin-bottom:0pt;text-align:${align}`))
        if (column) return `<td-${own ? ` bgcolor="${own}"` : ''} style="${edges()};${pads()}">${await content()}`
        const only = lines.filter(Boolean).length === 1 && !own
        if (/^(p|h[1-6]|pre)$/.test(tag) || (only && !hasBlocks(el, style))) return `<${/^h\d$/.test(tag) ? tag : 'p'} style="${say.join(';')};${own ? `background-color:${own};` : ''}${edges()};${pads()};text-align:${align};margin-top:${pt(s.marginTop)};margin-bottom:${pt(s.marginBottom)}">${tag === 'pre' ? keep(body) : body}</${/^h\d$/.test(tag) ? tag : 'p'}>`
        const share = Math.min(100, Math.round((rect.width / Math.max(1, el.parentElement?.clientWidth || wide)) * 100))
        return `<table border="0" cellspacing="0" cellpadding="0" width="${share}%"${share < 96 && s.marginLeft !== '0px' ? ' align="center"' : ''}><tr><td${own ? ` bgcolor="${own}"` : ''} style="${edges()};${pads()}">${await content()}</td></tr></table>${gap(s)}`
      }
      if (/^h[1-6]$/.test(tag)) return `<${tag} style="${say.join(';')};text-align:${align};margin-top:${pt(s.marginTop)};margin-bottom:${pt(s.marginBottom)}">${body}</${tag}>`
      if (tag === 'pre') return `<p style="${say.join(';')};margin-top:${pt(s.marginTop)};margin-bottom:${pt(s.marginBottom)}">${keep(body)}</p>`
      if (hasBlocks(el, style)) return tag === 'blockquote' ? `<blockquote>${body}</blockquote>` : body
      if (!body.trim()) return ''
      return `<p style="${say.join(';')};text-align:${align};line-height:${Math.round((parseFloat(s.lineHeight) / parseFloat(s.fontSize)) * 82) || 115}%;margin-left:${pt(Math.min(200, Math.max(0, tag === 'p' || tag === 'dd' ? parseFloat(s.marginLeft) : 0)))};margin-top:${pt(s.marginTop)};margin-bottom:${pt(s.marginBottom)}">${body}</p>`
    }
    return { html: (await Promise.all([...doc.body.childNodes].map((n) => write(n, ground, bodyStyle)))).join('\n'), ground }
  } finally {
    frame.remove()
  }
}

const para = (body: string, style: string) => (/<(p|h\d|table|ul|ol|blockquote)\b/.test(body) ? body : `<p style="${style}">${body.trim() || '<br>'}</p>`)
const gap = (s: CSSStyleDeclaration) => (parseFloat(s.marginBottom) >= 4 || parseFloat(s.marginTop) >= 4 ? `<p style="margin-top:0pt;margin-bottom:0pt;font-size:${pt(Math.min(30, Math.max(parseFloat(s.marginBottom), 4)) * 0.8)};line-height:100%"><br></p>` : '<p style="margin-top:0pt;margin-bottom:0pt;font-size:2pt;line-height:100%"><br></p>')
const keep = (body: string) => body.replace(/^\n/, '').replace(/ {2}/g, '&nbsp; ').replace(/\n/g, '<br>').replace(/\t/g, '&nbsp;&nbsp;&nbsp; ')
const hasBlocks = (el: Element, style: (e: Element) => CSSStyleDeclaration): boolean => [...el.children].some((c) => (!/^(inline|contents|none)/.test(style(c).display) && !/^(BR|IMG|SVG)$/i.test(c.tagName)) || hasBlocks(c, style))
const sideBySide = (kids: Element[]) => kids.some((k, i) => {
  if (!i) return false
  const [a, b] = [kids[i - 1].getBoundingClientRect(), k.getBoundingClientRect()]
  return b.left >= a.right - 2 && b.top < a.bottom - 2
})

async function picture(svg: SVGSVGElement, rect: DOMRect): Promise<string> {
  if (!rect.width || !rect.height) return ''
  const copy = svg.cloneNode(true) as SVGSVGElement
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  copy.setAttribute('width', String(rect.width))
  copy.setAttribute('height', String(rect.height))
  copy.style.color = getComputedStyle(svg).color
  const image = new Image()
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`
  try {
    await image.decode()
    const canvas = document.createElement('canvas')
    ;[canvas.width, canvas.height] = [Math.ceil(rect.width * 3), Math.ceil(rect.height * 3)]
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
    return `<img src="${canvas.toDataURL('image/png')}" width="${Math.round(rect.width)}" height="${Math.round(rect.height)}">`
  } catch {
    return ''
  }
}
