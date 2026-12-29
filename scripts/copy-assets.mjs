import { decompress as unpackFont } from 'woff2-encoder'
// Copies the runtime files that pdf.js, Tesseract and the conversion engines fetch by URL into
// public/vendor, so the app never depends on a CDN.
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { promisify } from 'node:util'
import { gzip } from 'node:zlib'
import { engines } from './engines.mjs'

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

// Conversion engines. Each folder carries its version, so a new release never meets an old cached file.
const folder = async (name) => {
  const dir = `${out}/${name}-${engines[name].version}`
  await mkdir(dir, { recursive: true })
  return { dir, from: `node_modules/${engines[name].package}` }
}

/** Static hosts rarely compress .wasm, so it is stored packed. Packing is slow, so the result is kept. */
async function pack(name, from, to) {
  const cache = `node_modules/.cache/ata/${name}-${engines[name].version}.gz`
  if (!existsSync(cache)) {
    await mkdir('node_modules/.cache/ata', { recursive: true })
    await writeFile(cache, await promisify(gzip)(await readFile(from), { level: 9 }))
  }
  await cp(cache, to)
}

const office = await folder('office')
for (const f of ['soffice.wasm.gz', 'soffice.data.gz', 'soffice.worker.js']) await cp(`${office.from}/assets/${f}`, `${office.dir}/${f}`)
// With only four threads ready, the engine can wait for ever on a fifth that cannot start.
const script = await readFile(`${office.from}/assets/soffice.js`, 'utf8')
if (!script.includes('var pthreadPoolSize=4;')) throw new Error('soffice.js changed: check the thread pool size')
await writeFile(`${office.dir}/soffice.js`, script.replace('var pthreadPoolSize=4;', 'var pthreadPoolSize=16;'))
const { packs, scripts } = JSON.parse(await readFile('src/data/officeFonts.json', 'utf8'))
const google = ([id, { from, styles }]) => styles.map((style) => [`${id}-${style}`, { Regular: '400Regular', Bold: '700Bold', Italic: '400Regular_Italic', BoldItalic: '700Bold_Italic' }[style], from])
for (const [name, style, from] of [...Object.entries(packs).filter(([, p]) => !p.from.startsWith('@')), ...scripts.map(([id, , from]) => [id, { from, styles: ['Regular'] }])].flatMap(google)) {
  const [folder, file] = from.split('/')
  await cp(`node_modules/@expo-google-fonts/${folder}/${style}/${file}_${style}.ttf`, `${office.dir}/fonts/${name}.ttf`)
}
for (const [style, weight] of [['Regular', 400], ['Bold', 700]]) {
  await writeFile(`${office.dir}/fonts/selawik-${style}.ttf`, await unpackFont(await readFile(`node_modules/@fontsource/selawik/files/selawik-latin-${weight}-normal.woff2`)))
}

const ffmpeg = await folder('ffmpeg')
await cp(`${ffmpeg.from}/dist/esm/ffmpeg-core.js`, `${ffmpeg.dir}/ffmpeg-core.js`)
await pack('ffmpeg', `${ffmpeg.from}/dist/esm/ffmpeg-core.wasm`, `${ffmpeg.dir}/ffmpeg-core.wasm.gz`)

const magick = await folder('magick')
await pack('magick', `${magick.from}/dist/x86/magick.wasm`, `${magick.dir}/magick.wasm.gz`)

const sevenzip = await folder('sevenzip')
await pack('sevenzip', `${sevenzip.from}/7zz.wasm`, `${sevenzip.dir}/7zz.wasm.gz`)
