// Copies the runtime files that pdf.js and Tesseract fetch by URL into
// public/vendor, so the app never depends on a CDN.
import { cp, mkdir, rm } from 'node:fs/promises'

const out = 'public/vendor'
await rm(out, { recursive: true, force: true })
await mkdir(`${out}/tesseract`, { recursive: true })

for (const dir of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) {
  await cp(`node_modules/pdfjs-dist/${dir}`, `${out}/pdfjs/${dir}`, { recursive: true })
}
await cp('node_modules/tesseract.js/dist/worker.min.js', `${out}/tesseract/worker.min.js`)
for (const v of ['lstm', 'simd-lstm', 'relaxedsimd-lstm']) {
  await cp(`node_modules/tesseract.js-core/tesseract-core-${v}.wasm.js`, `${out}/tesseract/tesseract-core-${v}.wasm.js`)
}
await cp('node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', `${out}/tesseract/eng.traineddata.gz`)
