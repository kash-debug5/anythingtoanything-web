# Anything to Anything (ATA)

A free file converter and PDF toolbox that runs in your browser. Convert between 106 kinds of file:
photos (HEIC too), Office files, video, sound, e-books, fonts, data and archives. Merge, split,
compress, edit and sign PDFs. Your files stay on your device.

**Website: <https://kash-debug5.github.io/ata>**

![Turn PDF into Word: a sheet of paper that is half PDF, half Word](public/og.png)

## About

Most file sites upload your document, change it on a server and send it back. ATA does the work
inside your own browser tab instead, so there is no upload, no account and no copy left somewhere
else.

- **Turn anything into anything:** drop any file on the page and pick what it should become. The
  table below lists the types
- **Keep the quality:** pictures keep their full size, and video and sound are copied without a second
  round of compression wherever the new type allows it. The page says what to expect of each type
- **Work on pages:** merge, split, reorder, rotate, crop, number, watermark, compress and repair
- **Handle private papers:** sign, redact, compare, unlock, and protect with AES-256
- **Save workflows:** chain tools together and run them in one go
- **Work offline:** after the first visit, the tools open without a connection

## What it converts

| Kind | Reads | Writes |
| --- | --- | --- |
| Pictures | JPG, PNG, WebP, HEIC, AVIF, JPEG XL, GIF, APNG, TIFF, SVG, BMP, ICO, ICNS, PSD, XCF, Camera RAW, JPEG 2000, TGA, DDS, EXR, HDR, PPM, PCX, QOI, EMF and WMF | JPG, PNG, WebP, AVIF, JPEG XL, GIF, APNG, TIFF, SVG, BMP, ICO, PSD, JPEG 2000, TGA, DDS, EXR, HDR, PPM, PCX, QOI |
| Documents | PDF, Word, DOC, ODT, RTF, Text, Markdown, HTML, Notebook, EML, MSG, VCF, ICS, Python | PDF, Word, DOC, ODT, RTF, Text, Markdown, HTML, VCF, Python |
| Spreadsheets and data | Excel, XLS, XLSB, ODS, CSV, TSV, DBF, JSON, JSON Lines, YAML, XML, TOML, GeoJSON, GPX, KML | Excel, XLS, ODS, CSV, TSV, JSON, JSON Lines, YAML, XML, TOML, GeoJSON, GPX, KML |
| Slides | PowerPoint, PPT, ODP | all of these |
| Video | MP4, MOV, MKV, WebM, AVI, WMV, M4V, MPG, TS, FLV, 3GP, OGV, RealVideo, DV and MXF | MP4, MOV, MKV, WebM, AVI, WMV, M4V, MPG, TS, FLV, 3GP, OGV |
| Sound | MP3, WAV, FLAC, M4A, AAC, OGG, Opus, WMA, AIFF, AMR, AC3, CAF, M4R, APE and others | MP3, WAV, FLAC, M4A, AAC, OGG, Opus, WMA, AIFF, AC3, CAF, M4R |
| E-books | EPUB, MOBI, AZW3, FB2, CBZ | EPUB |
| Fonts | TTF, OTF, WOFF, WOFF2 | all of these |
| Archives | ZIP, 7Z, RAR, TAR, TAR.GZ, TAR.BZ2, TAR.XZ, ISO and others | ZIP, 7Z, TAR, TAR.GZ, TAR.BZ2, TAR.XZ |
| Subtitles | SRT, VTT, ASS, SBV | all of these |

Types also cross over where the result is useful: a video becomes an MP3 or a GIF, a document becomes
pictures, a picture becomes text. Pairs that cannot give a usable file are not offered.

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
- **The first conversion of a kind needs a download**, which the browser then keeps: about 78 MB for
  Office files, 12 MB for video and sound, 6 MB for pictures.
- **Office files need the page to be isolated** (`crossOriginIsolated`). GitHub Pages cannot send the
  headers for that, so the service worker adds them, and the page may load again once. Where a browser
  blocks this, Word, Excel and PowerPoint files still become PDFs, with a simpler layout.
- **PDF to Word, PowerPoint and Excel has to rebuild the document,** because a PDF only stores where
  each letter sits. Simple pages come out close to the original. Busy ones need a look.
- **Fonts that cannot be shipped are replaced** by free ones of the same width, so lines break in the
  same places, but letters can look a little different.
- **HDR film becomes ordinary film** when it has to be encoded again, with its colours matched to
  ordinary screens. The browser's own encoder cannot do that well, so it takes longer than other film.
  Copying HDR film from MOV to MP4 or MKV changes nothing.
- **Not supported:** Pages, Numbers, Keynote, Visio, Publisher, WordPerfect, EPS, DjVu, InDesign, CAD
  files, PowerPoint 95 files, and files that are locked with a password (except PDFs and archives).
- **Tested in Chromium.** Safari and Firefox have not been tested.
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
src/data/formats.ts   every file type, and what it can become
src/data/pairs.ts     what to expect of each conversion, and the pages such as /heic-to-jpg/
src/lib/engine/       one module per PDF tool; no interface code
src/lib/convert/      the converter: pictures, media, office, documents, data, fonts and archives
src/lib/convert/look.ts keeps the colours, shape and lines of film when it is encoded again
scripts/engines.mjs   versions of the engines that are copied into public/vendor
src/components/       shared interface; workspaces/ holds the per-tool editors
src/views/            home, tool, workflows and information pages
src/sw.js             service worker template, filled in by vite.config.ts
tests/                engine, address and page tests
```

To add a tool, describe it in `src/data/tools.ts`, give it an engine in `src/lib/engine/index.ts` and
write its guide in `src/data/guides.ts`. Its page, menus, finder entry and sitemap line follow.

To add a file type, describe it in `src/data/formats.ts` and handle it in `src/lib/convert/index.ts`.
Its menus, tests and pages follow.

## Open-source parts

ATA stands on other people's work. These parts are fetched by the browser as separate files and run in
their own workers, unchanged except where noted.

| Part | Does | Licence | Source |
| --- | --- | --- | --- |
| LibreOffice, packaged as `@bentopdf/libreoffice-wasm` 2.3.1 | Office files | MPL-2.0 | [LibreOffice core](https://git.libreoffice.org/core), build `d1c9e0e4e1dd`; [package](https://www.npmjs.com/package/@bentopdf/libreoffice-wasm) |
| FFmpeg with x264, LAME, libvpx and others, packaged as `@ffmpeg/core` 0.13.0 | Video and sound | GPL-2.0-or-later | [ffmpeg.wasm](https://github.com/ffmpegwasm/ffmpeg.wasm), which holds the build scripts and links every library |
| ImageMagick, packaged as `@imagemagick/magick-wasm` 0.0.47 | Pictures | Apache-2.0 | [magick-wasm](https://github.com/dlemstra/magick-wasm) |
| 7-Zip, packaged as `7z-wasm` 1.2.0 | Archives | LGPL-2.1-or-later, with the unRAR restriction | [7z-wasm](https://github.com/use-strict/7z-wasm) |
| Tesseract, packaged as `tesseract.js` 7.0.0 | Text recognition | Apache-2.0 | [tesseract.js](https://github.com/naptha/tesseract.js) |
| PDF.js 6.5.438 | Reads PDFs | Apache-2.0 | [pdf.js](https://github.com/mozilla/pdf.js) |

- `scripts/copy-assets.mjs` makes one change to LibreOffice's loader: it starts 16 threads instead of 4.
  The package does not say where its build scripts are kept.
- The unRAR restriction means that the code which opens RAR files may not be used to build a program
  that makes them. ATA opens RAR files and never writes them.

The rest is bundled into the pages:

- **MPL-2.0:** [mediabunny](https://github.com/Vanilagy/mediabunny) and its AAC encoder
- **Apache-2.0:** [msgreader](https://github.com/HiraokaHyperTools/msgreader)
- **BSD:** [mammoth](https://github.com/mwilliamson/mammoth.js), [diff](https://github.com/kpdecker/jsdiff), [smol-toml](https://github.com/squirrelchat/smol-toml)
- **MIT, ISC or similar:** React, pdf-lib (the cantoo-scribe version), dnd-kit, docx, PptxGenJS, JSZip, fflate, fast-xml-parser,
  read-excel-file, write-excel-file, marked, turndown, postal-mime, mobi-parser, woff2-encoder, yaml, Lucide, imagetracerjs
- **Fonts, SIL Open Font License 1.1:** Anybody, Hanken Grotesk, Caveat, Dancing Script, Selawik, the Noto family and the other
  Google Fonts named in `src/data/officeFonts.json`. **Apache-2.0:** Homemade Apple

`package-lock.json` holds the exact version of each.
