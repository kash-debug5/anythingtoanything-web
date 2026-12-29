import { cannot, endingOf, formatOfName } from '../../data/formats'

/** Knows a file by its first bytes where they say, and by its name where they do not. */
export async function identify(file: File): Promise<string | null> {
  const named = formatOfName(file.name)
  const b = new Uint8Array(await file.slice(0, 600).arrayBuffer())
  const at = (i: number, s: string) => [...s].every((c, k) => b[i + k] === c.charCodeAt(0))
  const brand = at(4, 'ftyp') ? String.fromCharCode(...b.subarray(8, 12)) : ''
  const seen =
    b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? 'jpg'
    : at(1, 'PNG\r\n') ? (named === 'apng' ? 'apng' : 'png')
    : at(0, 'GIF8') ? 'gif'
    : at(0, 'RIFF') && at(8, 'WEBP') ? 'webp'
    : at(0, 'RIFF') && at(8, 'WAVE') ? 'wav'
    : at(0, 'RIFF') && at(8, 'AVI ') ? 'avi'
    : /^(avif|avis)$/.test(brand) ? 'avif'
    : /^(heic|heix|hevc|hevx|heim|heis|mif1|msf1)$/.test(brand) ? 'heic'
    : at(0, '%PDF-') ? 'pdf'
    : at(0, 'Rar!') ? (named === 'cbz' ? 'cbz' : 'rar')
    : at(0, '7z\xbc\xaf') ? (named === 'cbz' ? 'cbz' : '7z')
    : at(0, 'fLaC') ? 'flac'
    : at(0, '8BPS') ? 'psd'
    : at(0, 'wOF2') ? 'woff2'
    : at(0, 'wOFF') ? 'woff'
    : at(0, 'OTTO') ? 'otf'
    : at(0, '{\\rtf') ? 'rtf'
    : null
  if (!named) {
    if (seen) return seen
    // Many of these are ZIP or text files inside, but that is not what their owner wants to hear.
    if (cannot[endingOf(file.name)]) return null
    if (at(0, 'PK\x03\x04')) return 'zip'
    if (brand) return 'mp4'
    if (at(0, 'ID3') || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) return 'mp3'
    if (at(0, 'OggS')) return 'ogg'
    if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf) return 'mkv'
    if (at(0, '<svg')) return 'svg'
    // Letters and nothing else: a note without an ending.
    if (b.length && !b.some((x) => x < 9 || (x > 13 && x < 27) || x === 127)) return 'txt'
    return null
  }
  // A name can be wrong: many "photo.jpg" files are really HEIC or WebP.
  if (seen && seen !== named && !(named === 'raw' || (seen === 'pdf' && endingOf(file.name) === 'ai') || (seen === 'jpg' && named === 'jp2'))) return seen
  // Web shops and banks often name a table "report.xls" that is really a web page, a newer workbook or plain text.
  if (/^(docx|xlsx|pptx|doc|xls|ppt)$/.test(named)) {
    const old = named.slice(0, 3)
    if (b[0] === 0xd0 && b[1] === 0xcf && named.length === 4) return (await isLocked(file)) ? named : old
    if (at(0, 'PK\x03\x04') && named.length === 3) return `${named}x`
    if (named.startsWith('xls') && b.length && b[0] !== 0xd0 && b[0] !== 0x50) {
      const text = new TextDecoder().decode(b).trimStart()
      if (!b.some((x) => x < 9 || (x > 13 && x < 27)) && !text.startsWith('<')) return /\t/.test(text) ? 'tsv' : /[,;]/.test(text) ? 'csv' : named
    }
    if (named === 'doc' && /^\s*<(!doctype|html)/i.test(new TextDecoder().decode(b))) return 'html'
  }
  return named
}
async function isLocked(file: File) {
  const { oleParts } = await import('./check')
  return oleParts(new Uint8Array(await file.arrayBuffer()))?.has('EncryptedPackage') ?? false
}
