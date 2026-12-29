import { PDFName, PDFRawStream, type PDFDocument, type PDFImage } from '@cantoo/pdf-lib'
import { unzlibSync } from 'fflate'

const parts: Record<string, number> = { 'RGB ': 3, GRAY: 1, CMYK: 4 }
const letters = (b: Uint8Array, at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n))

/** The colour profile inside a JPEG or PNG. Phones use one, because they record more colours than most screens show. */
export function profileOf(b: Uint8Array): Uint8Array | null {
  const found: Uint8Array[] = []
  if (b[0] === 0xff && b[1] === 0xd8) {
    // A long profile is spread over several segments, each with its number.
    for (let i = 2; i + 4 < b.length && b[i] === 0xff && b[i + 1] !== 0xda; i += 2 + (b[i + 2] << 8) + b[i + 3]) {
      if (b[i + 1] === 0xe2 && letters(b, i + 4, 11) === 'ICC_PROFILE') found[b[i + 16]] = b.subarray(i + 18, i + 2 + (b[i + 2] << 8) + b[i + 3])
    }
  } else if (b[0] === 0x89 && b[1] === 0x50) {
    const view = new DataView(b.buffer, b.byteOffset, b.byteLength)
    for (let i = 8; i + 12 < b.length; i += 12 + view.getUint32(i)) {
      const kind = letters(b, i + 4, 4)
      if (kind === 'IDAT') break
      if (kind !== 'iCCP') continue
      const data = b.subarray(i + 8, i + 8 + view.getUint32(i))
      try {
        found.push(unzlibSync(data.subarray(data.indexOf(0) + 2)))
      } catch {
        return null
      }
    }
  }
  const whole = found.filter(Boolean)
  if (!whole.length) return null
  const out = new Uint8Array(whole.reduce((n, x) => n + x.length, 0))
  let at = 0
  for (const x of whole) {
    out.set(x, at)
    at += x.length
  }
  return out.length > 128 && letters(out, 36, 4) === 'acsp' ? out : null
}

/** Tells a PDF which colours the picture was made for. Without this, a phone's photo looks dull in it. */
export async function keepColours(doc: PDFDocument, image: PDFImage, bytes: Uint8Array) {
  const profile = profileOf(bytes)
  if (!profile) return
  await image.embed()
  const stream = doc.context.lookup(image.ref)
  if (!(stream instanceof PDFRawStream)) return
  const name = PDFName.of('ColorSpace')
  const space = String(stream.dict.get(name))
  const n = { '/DeviceRGB': 3, '/DeviceGray': 1, '/DeviceCMYK': 4 }[space]
  if (!n || parts[letters(profile, 16, 4)] !== n) return
  const kept = doc.context.register(doc.context.flateStream(profile, { N: n, Alternate: space.slice(1) }))
  stream.dict.set(name, doc.context.obj([PDFName.of('ICCBased'), kept]))
}
