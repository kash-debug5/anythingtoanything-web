/* A look at a file before an engine opens it. Office files that are locked or cut short would make the
   Office engine ask a question that nobody can see, and wait for ever. */

const u16 = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8)
const u32 = (b: Uint8Array, i: number) => (u16(b, i) | (u16(b, i + 2) << 16)) >>> 0

/** The parts of an older Office file (DOC, XLS, PPT, MSG): the name of each, and where it starts. */
export function oleParts(b: Uint8Array): Map<string, number> | null {
  if (b.length < 1536 || u32(b, 0) !== 0xe011cfd0) return null
  const size = 1 << u16(b, 30)
  const at = (sector: number) => (sector + 1) * size
  // The allocation table names the sector that follows each sector.
  const after = (sector: number) => {
    const table = u32(b, 76 + 4 * Math.floor(sector / (size / 4)))
    return table < 0xfffffffa && at(table) + size <= b.length ? u32(b, at(table) + 4 * (sector % (size / 4))) : 0xffffffff
  }
  const parts = new Map<string, number>()
  const seen = new Set<number>()
  let small = 0
  for (let sector = u32(b, 48); sector < 0xfffffffa && !seen.has(sector) && at(sector) + size <= b.length; sector = after(sector)) {
    if (!seen.size) small = u32(b, at(sector) + 116)
    seen.add(sector)
    for (let i = at(sector); i < at(sector) + size; i += 128) {
      const letters = Math.max(0, u16(b, i + 64) / 2 - 1)
      if (!(letters > 0 && letters < 32)) continue
      const start = u32(b, i + 116)
      let from = at(start)
      if (b[i + 66] === 2 && u32(b, i + 120) < 4096) {
        // Short parts share one long one, in pieces of 64 bytes.
        let home = small
        for (let n = Math.floor((start * 64) / size); n > 0 && home < 0xfffffffa; n--) home = after(home)
        from = at(home) + ((start * 64) % size)
      }
      parts.set(String.fromCharCode(...Array.from({ length: letters }, (_, k) => u16(b, i + k * 2))), from)
    }
  }
  return parts
}

/** False when an older Office file ends before its last part does. */
function whole(b: Uint8Array): boolean {
  const size = 1 << u16(b, 30)
  const at = (sector: number) => (sector + 1) * size
  const tables = u32(b, 44)
  if (b.length < 1536 || size < 512 || size > 4096 || !tables) return false
  // The last table that is listed in the header knows the last sector in use.
  let last = 0
  for (let n = 0; n < Math.min(tables, 109); n++) {
    const table = at(u32(b, 76 + 4 * n))
    if (table + size > b.length) return false
    for (let i = 0; i < size / 4; i++) if (u32(b, table + 4 * i) !== 0xffffffff) last = Math.max(last, n * (size / 4) + i)
  }
  return at(last) < b.length
}

function locked(b: Uint8Array): boolean {
  const parts = oleParts(b)
  if (!parts) return false
  if (parts.has('EncryptedPackage') || parts.has('EncryptedSummary')) return true
  const word = parts.get('WordDocument')
  if (word !== undefined && word + 12 < b.length) return (u16(b, word + 10) & 0x100) !== 0
  let at = parts.get('Workbook') ?? parts.get('Book') ?? Infinity
  // A locked workbook says so in one of its first records.
  for (let n = 0; n < 8 && at + 4 < b.length; n++) {
    if (u16(b, at) === 0x2f) return true
    at += 4 + u16(b, at + 2)
  }
  return false
}

const cut = (file: File) => `“${file.name}” is not complete. It may be a download that stopped halfway.`
const zipped = /^(docx|xlsx|xlsb|pptx|odt|ods|odp|epub)$/

/** Throws, in plain words, for a file that cannot be opened. */
export async function check(file: File, from: string): Promise<void> {
  if (!file.size) throw new Error(`“${file.name}” is empty.`)
  if (!zipped.test(from) && !/^(doc|xls|ppt)$/.test(from)) return
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer())
  if (head[0] === 0xd0) {
    const b = new Uint8Array(await file.arrayBuffer())
    if (locked(b)) throw new Error(`“${file.name}” is protected with a password. Open it in the app it was made with, save it without the password, then try again.`)
    if (!whole(b)) throw new Error(cut(file))
    const parts = [...(oleParts(b)?.keys() ?? [])]
    if (parts.includes('PersistentStorage Directory')) throw new Error(`“${file.name}” was saved by PowerPoint 95, which ATA cannot read. Open it in a newer PowerPoint, save it as PPTX, then convert that file here.`)
    if (!parts.some((p) => /^(WordDocument|Workbook|Book|PowerPoint Document|PP40)$/i.test(p))) throw new Error(`“${file.name}” is damaged, or it is not the type its name says.`)
    return
  }
  if (!zipped.test(from) && head[0] !== 0x50) return
  if (head[0] !== 0x50 || head[1] !== 0x4b) {
    // Flat XML files of OpenOffice are plain text.
    if (/^(odt|ods|odp)$/.test(from) && head[0] === 0x3c) return
    throw new Error(`“${file.name}” is damaged, or it is not the type its name says.`)
  }
  // The list of parts stands at the end, so a download that stopped halfway has none.
  const tail = new Uint8Array(await file.slice(-66_000).arrayBuffer())
  let end = tail.length - 22
  while (end >= 0 && u32(tail, end) !== 0x06054b50) end--
  if (end < 0) throw new Error(cut(file))
  if (/^od/.test(from)) {
    const { unzipSync, strFromU8 } = await import('fflate')
    const list = unzipSync(new Uint8Array(await file.arrayBuffer()), { filter: (f) => f.name === 'META-INF/manifest.xml' })['META-INF/manifest.xml']
    if (list && /encryption-data/.test(strFromU8(list))) throw new Error(`“${file.name}” is protected with a password. Open it in the app it was made with, save it without the password, then try again.`)
  }
}

/** Swaps the codes and paths that engines answer with for words. */
export function plainer(e: unknown, file: File): Error {
  const error = e instanceof Error ? e : new Error(String(e))
  if (!/^\d+$|' @ (error|fatal|corrupt)|^\[[^\]]+ @ 0x|^\[(out|in|vost|aost|vist|aist)#|Invalid data found|moov atom|Conversion failed|Error (opening|while|submitting|sending)|RuntimeError|table index|unreachable/i.test(error.message)) return error
  console.info(error.message)
  return new Error(/exhausted|limit exceeded/i.test(error.message) ? 'This file needs more memory than the browser can give. Close other tabs, or try it on a computer.' : `“${file.name}” could not be converted. It may be damaged or incomplete, or a rare kind of its type.`)
}
