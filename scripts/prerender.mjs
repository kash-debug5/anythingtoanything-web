// Writes one HTML file per page into dist/, so every tool has its own address, title and text
// that search engines, link previews and people without scripts can read.
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

const { factsFor, isConvert, isTool, metaFor, pageRoutes, render } = await import(pathToFileURL(resolve('dist-ssr/entry-server.js')).href)
const template = await readFile('dist/index.html', 'utf8')
const site = process.env.SITE_URL ? new URL(process.env.SITE_URL).href.replace(/\/?$/, '/') : null

// Tool pages need this file at once, so the browser is told about it early.
const files = await readdir('dist/assets')
const toolCode = files.find((f) => /^ToolView-.*\.js$/.test(f))
const convertCode = files.find((f) => /^ConvertView-.*\.js$/.test(f))
const assets = template.match(/src="([^"]*\/assets\/)/)[1]

const text = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

function page(route, { empty = false } = {}) {
  const { title, description, hidden } = metaFor(route)
  const url = site && site + (route === 'home' ? '' : `${route}/`)
  const facts = url && factsFor(route, url)
  const head = [
    hidden && '<meta name="robots" content="noindex" />',
    !hidden && url && `<link rel="canonical" href="${url}" />`,
    `<meta property="og:title" content="${text(title)}" />`,
    `<meta property="og:description" content="${text(description)}" />`,
    '<meta property="og:type" content="website" />',
    '<meta property="og:site_name" content="ATA: Anything to Anything" />',
    url && `<meta property="og:url" content="${url}" />`,
    site && `<meta property="og:image" content="${site}og.png" />`,
    site && '<meta property="og:image:width" content="1200" />',
    site && '<meta property="og:image:height" content="630" />',
    site && '<meta property="og:image:alt" content="Turn PDF into Word: a sheet of paper that is half PDF, half Word" />',
    '<meta name="twitter:card" content="summary_large_image" />',
    toolCode && isTool(route) && `<link rel="modulepreload" crossorigin href="${assets}${toolCode}" />`,
    convertCode && isConvert(route) && `<link rel="modulepreload" crossorigin href="${assets}${convertCode}" />`,
    facts && `<script type="application/ld+json">${JSON.stringify(facts).replace(/</g, '\\u003c')}</script>`,
  ].filter(Boolean)
  const put = { '<!--page-->': head.join('\n    ') }
  if (!empty) put['<div id="root"></div>'] = `<div id="root" data-route="${route}">${render(route)}</div>`
  let html = template
    .replace(/<title>.*?<\/title>/s, () => `<title>${text(title)}</title>`)
    .replace(/(<meta name="description" content=")[^"]*/, (_, a) => a + text(description))
  for (const [from, to] of Object.entries(put)) {
    if (!html.includes(from)) throw new Error(`dist/index.html has no ${from}`)
    html = html.replace(from, () => to)
  }
  return html
}

for (const route of pageRoutes) {
  const dir = route === 'home' ? 'dist' : `dist/${route}`
  await mkdir(dir, { recursive: true })
  await writeFile(`${dir}/index.html`, page(route))
}
// Saved workflows exist only in the visitor's browser, so their page starts empty.
await mkdir('dist/run', { recursive: true })
await writeFile('dist/run/index.html', page('run-', { empty: true }))
await writeFile('dist/404.html', page('404'))

if (site) {
  const urls = pageRoutes.filter((r) => !metaFor(r).hidden).map((r) => `  <url><loc>${site}${r === 'home' ? '' : `${r}/`}</loc></url>`)
  await writeFile('dist/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`)
  await writeFile('dist/robots.txt', `User-agent: *\nAllow: /\n\nSitemap: ${site}sitemap.xml\n`)
}
await rm('dist-ssr', { recursive: true, force: true })
console.log(`${pageRoutes.length} pages written${site ? ` for ${site}` : '. Set SITE_URL to add the sitemap, canonical links and share image.'}`)
