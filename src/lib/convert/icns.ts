/** The largest picture in a Mac icon. Modern ones hold PNG or JPEG 2000 files, one for each size. */
export async function fromIcns(file: Blob): Promise<{ blob: Blob; type: 'png' | 'jp2' }> {
  const b = new Uint8Array(await file.arrayBuffer())
  const d = new DataView(b.buffer)
  let best: Uint8Array<ArrayBuffer> | null = null
  for (let at = 8; at + 8 <= b.length; ) {
    const size = d.getUint32(at + 4)
    if (size < 8) break
    const part = b.slice(at + 8, at + size)
    const known = (part[0] === 0x89 && part[1] === 0x50) || (part[4] === 0x6a && part[5] === 0x50) || (part[0] === 0xff && part[1] === 0x4f)
    if (known && (!best || part.length > best.length)) best = part
    at += size
  }
  if (!best) throw new Error('This icon is in a very old Mac format that cannot be read here.')
  return { blob: new Blob([best]), type: best[0] === 0x89 ? 'png' : 'jp2' }
}
