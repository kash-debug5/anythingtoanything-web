// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { check, plainer } from '../src/lib/convert/check'
import { tablesIn } from '../src/lib/convert/data'
import { identify } from '../src/lib/convert/identify'
import { convertAll } from '../src/lib/convert'

const file = (name: string, ...parts: BlobPart[]) => new File(parts, name)
const heic = new Uint8Array([0, 0, 0, 24, ...[...'ftypheic'].map((c) => c.charCodeAt(0)), 0, 0, 0, 0])
const ole = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, ...new Array(600).fill(0)])

describe('knowing a file', () => {
  it('trusts the content over a wrong name', async () => {
    expect(await identify(file('IMG_1.jpg', heic))).toBe('heic')
    expect(await identify(file('letter.doc', 'PK\x03\x04rest'))).toBe('docx')
    expect(await identify(file('sales.xls', 'name\tcount\nbean\t4\n'))).toBe('tsv')
    expect(await identify(file('note', 'plain words'))).toBe('txt')
    expect(await identify(file('script.py', 'print(1)'))).toBe('py')
  })
  it('does not call a Pages, Visio or EPS file a ZIP or a text', async () => {
    for (const f of [file('a.pages', 'PK\x03\x04'), file('a.vsdx', 'PK\x03\x04'), file('a.eps', '%!PS-Adobe-3.0 EPSF-3.0\n')]) expect(await identify(f)).toBeNull()
    expect(await identify(file('backup.dat', 'PK\x03\x04'))).toBe('zip')
  })
  it('says what is wrong before an engine is asked', async () => {
    await expect(check(file('a.png'), 'png')).rejects.toThrow('empty')
    await expect(check(file('a.docx', 'PK\x03\x04cut'), 'docx')).rejects.toThrow(/not complete/)
    await expect(check(file('a.doc', ole), 'doc')).rejects.toThrow()
    expect(plainer(new Error('12345678'), file('a.png')).message).toContain('“a.png” could not be converted')
    expect(plainer(new Error('This book is copy-protected.'), file('a.epub')).message).toBe('This book is copy-protected.')
  })
})

describe('tables hidden in web pages', () => {
  it('reads a web page saved as a workbook', () => {
    const [sheet] = tablesIn('<html><body><table><tr><th>Name</th><th>Count</th></tr><tr><td>Bean</td><td>4</td></tr></table></body></html>')
    expect(sheet.rows).toEqual([['Name', 'Count'], ['Bean', 4]])
  })
})

describe('batches', () => {
  const table = (name: string) => ({ file: file(name, 'a,b\n1,2\n'), from: name.endsWith('tsv') ? 'tsv' : 'csv' })
  it('gives results with the same name a name of their own', async () => {
    const { outputs } = await convertAll([table('list.csv'), table('list.tsv'), table('LIST.tsv')], 'json', {}, () => {})
    expect(outputs.map((o) => o.name)).toEqual(['list.json', 'list (tsv).json', 'LIST (2).json'])
  })
  it('goes on when one file fails, and says which', async () => {
    const { outputs, note } = await convertAll([table('good.csv'), { file: file('bad.json', '{"a":'), from: 'json' }], 'xml', {}, () => {})
    expect(outputs).toHaveLength(1)
    expect(note).toContain('bad.json')
  })
})
