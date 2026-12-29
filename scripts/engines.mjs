// The conversion engines and their installed versions, shared by copy-assets and the build.
import { readFileSync } from 'node:fs'

const packages = { office: '@bentopdf/libreoffice-wasm', ffmpeg: '@ffmpeg/core', magick: '@imagemagick/magick-wasm', sevenzip: '7z-wasm' }

export const engines = Object.fromEntries(
  Object.entries(packages).map(([name, id]) => [name, { package: id, version: JSON.parse(readFileSync(`node_modules/${id}/package.json`, 'utf8')).version }]),
)
