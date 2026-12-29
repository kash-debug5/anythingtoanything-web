/// <reference lib="webworker" />
import { AlphaAction, ColorProfile, ColorSpace, CompositeOperator, CompressionMethod, Gravity, MagickColor, MagickFormat, MagickImageCollection, MagickReadSettings, Percentage, initializeImageMagick, type IMagickImage, type IMagickImageCollection } from '@imagemagick/magick-wasm'
import { serve, type Made } from './engines'
import { linear, srgb } from './srgb'

export interface ImageJob {
  bytes: ArrayBuffer
  from: string
  to: string
  /** 1 to 100. At 100, formats that can will store every pixel exactly. */
  quality: number
  /** Longest side in pixels, or 0 to keep the size. */
  side: number
  /** Keep the camera's details: date, place, settings. */
  details: boolean
  /** What shows through where the picture is see-through and the new format cannot be. */
  back: string
  /** Save every page or frame, not only the first. */
  every: boolean
  /** Further pictures that go into the same file, as pages. */
  more?: ArrayBuffer[]
}

/** Magick's own names, where they differ from the file ending. */
const names: Record<string, string> = { jpg: 'JPEG', tif: 'TIFF', heif: 'HEIC', apng: 'APNG', hdr: 'HDR', jp2: 'JP2' }
const nameOf = (f: string) => (names[f] ?? f.toUpperCase()) as MagickFormat

const noAlpha = /^(jpg|bmp|ppm|pcx|hdr)$/
const moving = /^(gif|webp|apng)$/
const paged = /^(tiff|pdf)$/
/** Formats that carry a colour profile, so wide colours survive. */
const profiled = /^(jpg|png|apng|webp|tiff|avif|jxl|psd|jp2|pdf)$/

let print: ArrayBuffer

serve(async (m: { init: true; wasm: ArrayBuffer; print: ArrayBuffer } | ImageJob): Promise<Made[] | void> => {
  if ('init' in m) {
    print = m.print
    return initializeImageMagick(new Uint8Array(m.wasm))
  }
  const { from, to, quality, side, details, back, every } = m
  const pages = Boolean(m.more?.length)
  const settings = new MagickReadSettings()
  // The type of a file is judged by its contents, except where those say nothing.
  if (/^(ico|cur|tga|pcx|psd|xcf|dds|pict|wbmp|hdr|svg)$/.test(from)) settings.format = nameOf(from)
  if (/^(dng|cr2|cr3|nef|nrw|arw|raf|rw2|orf|pef|srw|3fr|erf|kdc|dcr|mrw|x3f|iiq|mef|mos|raw|sr2|srf|rwl)$/.test(from)) {
    settings.format = nameOf(from)
    settings.setDefine('dng:use-camera-wb', 'true')
    settings.setDefine('dng:output-color', 'srgb')
  }
  const all = MagickImageCollection.create()
  try {
    all.read(new Uint8Array(m.bytes), settings)
    for (const page of m.more ?? []) {
      const next = MagickImageCollection.create()
      next.read(new Uint8Array(page), settings)
      while (next.length) all.push(next.shift()!)
    }
    if (!all.length) throw new Error('There is no picture in this file.')
    let frames: IMagickImage[] = [...all]
    // A Photoshop file starts with the finished picture, then its layers. An icon holds one picture in many sizes.
    if (/^(psd|psb|heic|heif|xcf)$/.test(from)) frames = [frames[0]]
    else if (/^(ico|cur|icns)$/.test(from)) frames = [frames.reduce((a, b) => (b.width * b.height > a.width * a.height ? b : a))]
    else if (frames.length > 1 && moving.test(from)) all.coalesce()
    else if (/^(tiff)$/.test(from)) frames = frames.filter((f) => f.width > 200 || f.width >= frames[0].width / 2)
    if (frames.length > 1 && moving.test(from)) frames = [...all]
    const together = frames.length > 1 && ((moving.test(from) && moving.test(to)) || (paged.test(to) && (pages || !moving.test(from))))
    if (!together && !every && (moving.test(from) || !paged.test(from))) frames = frames.slice(0, 1)

    for (const f of frames) prepare(f)
    const write = (image: IMagickImage | IMagickImageCollection) => image.write(nameOf(to), (d) => new Uint8Array(d))
    if (together) return [{ name: '', data: write(all) }]
    return frames.map((f, i) => ({ delay: f.animationDelay * (1000 / (f.animationTicksPerSecond || 100)), name: frames.length > 1 ? String(i + 1).padStart(String(frames.length).length, '0') : '', data: write(f) }))
  } finally {
    all.dispose()
  }

  /** GIF pixels are either solid or fully clear. Half-clear ones are mixed with the ground colour, so they do not vanish. */
  function solid(f: IMagickImage) {
    f.clone((mask) => {
      mask.alpha(AlphaAction.Extract)
      mask.threshold(new Percentage(12))
      f.backgroundColor = new MagickColor(back)
      f.alpha(AlphaAction.Remove)
      f.composite(mask, CompositeOperator.CopyAlpha)
    })
  }

  function prepare(f: IMagickImage) {
    f.autoOrient()
    if (from === 'exr' && to !== 'exr') f.transformColorSpace(new ColorProfile(linear), new ColorProfile(srgb))
    if (f.colorSpace === ColorSpace.RGB) f.colorSpace = ColorSpace.sRGB
    if (to === 'exr' && from !== 'exr') f.colorSpace = ColorSpace.RGB
    if (to === 'gif' && f.hasAlpha && !moving.test(from)) solid(f)
    const cmyk = f.colorSpace === ColorSpace.CMYK
    if ((cmyk && !/^(tiff|psd)$/.test(to)) || (!profiled.test(to) && f.getColorProfile())) {
      const screen = new ColorProfile(srgb)
      // Print colours without a profile are read as standard US print.
      if (cmyk && !f.getColorProfile()) f.transformColorSpace(new ColorProfile(new Uint8Array(print)), screen)
      else f.transformColorSpace(screen)
    }
    if (noAlpha.test(to) && f.hasAlpha) {
      f.backgroundColor = new MagickColor(back)
      f.alpha(AlphaAction.Remove)
    }
    if (side && Math.max(f.width, f.height) > side) f.resize(...(f.width >= f.height ? [side, Math.max(1, Math.round((f.height * side) / f.width))] : [Math.max(1, Math.round((f.width * side) / f.height)), side]) as [number, number])
    if (!details) for (const p of ['exif', 'iptc', 'xmp', '8bim']) f.removeProfile(p)
    const set = (format: string, name: string, value: string) => f.settings.setDefine(format as MagickFormat, name, value)
    f.quality = quality
    if (to === 'jpg') set('JPEG', 'sampling-factor', quality >= 90 ? '4:4:4' : '4:2:0')
    if (to === 'webp') {
      set('WEBP', 'lossless', quality >= 100 ? 'true' : 'false')
      set('WEBP', 'method', '4')
      set('WEBP', 'use-sharp-yuv', 'true')
    }
    if (to === 'avif') {
      set('HEIC', 'speed', '9')
      if (quality >= 90) set('HEIC', 'chroma', '444')
    }
    // The usual effort takes most of a minute for a phone photo, to save a few percent of its size.
    if (to === 'jxl') set('JXL', 'effort', quality >= 100 ? '3' : '4')
    if (to === 'png' || to === 'apng') f.quality = 75
    if (to === 'tiff') f.settings.compression = CompressionMethod.LZW
    if (to === 'dds') set('DDS', 'compression', 'none')
    if (to === 'ico') {
      const big = Math.max(f.width, f.height)
      if (f.width !== f.height) {
        // Icons are square: centre the picture on a clear ground.
        f.backgroundColor = new MagickColor(0, 0, 0, 0)
        f.alpha(AlphaAction.Set)
        f.extent(big, big, Gravity.Center)
      }
      set('ICON', 'auto-resize', [256, 128, 64, 48, 32, 16].filter((s) => s <= Math.max(16, big)).join(','))
    }
  }
})
