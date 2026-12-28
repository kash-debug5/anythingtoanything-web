# Anything to Anything (ATA)

Free PDF and file tools that run in your browser. Merge, split, compress, convert, edit and sign.
Your files stay on your device.

**Website: <https://kash-debug5.github.io/anythingtoanything-web/>**

![Turn PDF into Word: a sheet of paper that is half PDF, half Word](public/og.png)

## About

ATA is a set of 34 small tools for everyday paperwork. Most file sites upload your document, change
it on a server and send it back. ATA does the work inside your own browser tab instead, so there is
no upload, no account and no copy left somewhere else.

- **Turn anything into anything:** PDF to and from Word, Excel, PowerPoint and JPG, plus HTML, text
  and Markdown
- **Work on pages:** merge, split, reorder, rotate, crop, number, watermark, compress and repair
- **Handle private papers:** sign, redact, compare, unlock, and protect with AES-256
- **Save workflows:** chain tools together and run them in one go
- **Work offline:** after the first visit, the tools open without a connection

## This repository

This is the website version of ATA. Each tool has its own address, such as `/merge-pdf/`, with its
own title, a short guide and answers. Pages are written as plain HTML at build time, so search
engines, link previews and slow connections get the content straight away.

## Run it

You need Node 22.12 or newer.

```bash
npm install
npm run dev        # development server, http://localhost:5173
npm run build      # type-check, build and write every page to dist/
npm run preview    # serve dist/, http://localhost:4173
npm test           # unit tests
```

Set `SITE_URL` to the public address when you build for release. It sets the folder the site is
served from and adds the sitemap, canonical links and share image:

```bash
SITE_URL=https://example.com/ npm run build
```

## Publish it

`.github/workflows/pages.yml` tests, builds and publishes every push to `main`. GitHub Pages must be
turned on first (Settings, Pages, Source: GitHub Actions), or the publish step fails. To publish without a new push,
open the Actions tab, choose "Test and publish" and select "Run workflow".

If you use your own domain, add a repository variable named `SITE_URL` with its address.

## Known limits

- **Translate is a preview.** It shows the screens and says that nothing was translated. To make it
  real, connect a service in `translate` in `src/lib/engine/insights.ts`. That would send document
  text off the device, so update the privacy wording in `src/data/content.ts` at the same time.
- **Office conversions are rebuilt, not cloned.** Text, headings, tables and pictures carry over.
  Exact fonts, columns, charts and animations do not.
- **OCR** reads English only.
- **PDF to PDF/A** adds the archive metadata and colour profile. Check the file with a validator
  such as veraPDF if you must prove conformance.
- **The terms are plain-language notes**, not reviewed by a lawyer. They are in `src/data/content.ts`.
- **The privacy page describes this code on GitHub Pages.** If you add analytics, an outside service or
  another host, change it in the same commit.

## Where things are

```
DESIGN_SPEC.md        colours, type, spacing and layout
scripts/prerender.mjs writes one HTML file per page, the sitemap and the 404 page
src/entry-server.tsx  draws a page at build time
src/data/tools.ts     tool list and options
src/data/guides.ts    the steps and answers under each tool
src/data/meta.ts      page titles, descriptions and what search engines may list
src/lib/router.ts     addresses, links and the Back button
src/lib/engine/       one module per job type; no interface code
src/components/       shared interface; workspaces/ holds the per-tool editors
src/views/            home, tool, workflows and information pages
src/sw.js             service worker template, filled in by vite.config.ts
tests/                engine, address and page tests
```

To add a tool, describe it in `src/data/tools.ts`, give it an engine in `src/lib/engine/index.ts` and
write its guide in `src/data/guides.ts`. Its page, menus, finder entry and sitemap line follow.
