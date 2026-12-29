import { describe, expect, it } from 'vitest'
import { article, canConvert, cannot, endingOf, formatById, formatOfName, formats, likely, optionsFor, pairOf, popular, sharedTargets, slugOf, startOptions, targetsFor } from '../src/data/formats'
import { pairPage, qualityOf, topPairs } from '../src/data/pairs'
import { stocksFor } from '../src/data/stocks'
import { kindOf, toolById, toolFor } from '../src/data/tools'
import { needsOffice } from '../src/lib/convert/plan'

const file = (name: string, type = '') => new File(['x'], name, { type })

describe('formats', () => {
  it('has one home for every file ending', () => {
    const seen = new Map<string, string>()
    for (const f of formats) for (const e of f.ext) {
      expect(seen.get(e), `.${e} is in ${seen.get(e)} and ${f.id}`).toBeUndefined()
      seen.set(e, f.id)
      expect(cannot[e], e).toBeUndefined()
    }
  })
  it('reads the type from a name', () => {
    expect(['a.HEIC', 'b.tar.gz', 'c.jpeg', 'my.file.docx', 'clip.MTS', 'none'].map(formatOfName)).toEqual(['heic', 'tgz', 'jpg', 'docx', 'ts', null])
    expect(endingOf('x.tar.bz2')).toBe('tar.bz2')
  })
  it('offers only targets that exist, never the same type, and always something', () => {
    for (const f of formats) {
      const list = targetsFor(f.id)
      expect(list.length, f.id).toBeGreaterThan(0)
      expect(new Set(list).size, f.id).toBe(list.length)
      expect(list).not.toContain(f.id)
      for (const t of list) expect(formatById.has(t), `${f.id} to ${t}`).toBe(true)
      expect(list, f.id).toContain(likely(f.id))
    }
    expect(targetsFor(null)).toEqual(['zip'])
  })
  it('puts "an" where it is said', () => {
    expect(['MP4', 'MP3', 'MKV', 'M4A', 'SVG', 'EPUB', 'RTF file', 'XML', 'HTML', 'ODT', 'AVI', 'Excel file', 'SRT', 'ICO', 'FLV'].map(article)).toEqual(Array(15).fill('an'))
    expect(['HEIC', 'PNG', 'MOV', 'MOBI', 'Markdown file', 'WAV', 'FLAC', 'RAR', 'RAW photo', '7Z', 'ZIP', 'Word file', 'TIFF', 'JPG', 'text file', 'notebook'].map(article)).toEqual(Array(16).fill('a'))
  })
  it('finds what mixed files can all become', () => {
    expect(sharedTargets(['heic', 'png'])).toContain('jpg')
    expect(sharedTargets(['jpg', 'png'])).toContain('jpg')
    expect(sharedTargets(['mp3', 'docx'])).toEqual(['zip'])
    expect(sharedTargets([])).toEqual([])
  })
  it('gives every option a start value and a unique key', () => {
    for (const f of formats) for (const t of targetsFor(f.id)) {
      const fields = optionsFor(f.id, t)
      expect(new Set(fields.map((x) => x.key)).size, `${f.id} to ${t}`).toBe(fields.length)
      expect(Object.keys(startOptions(fields)).length).toBe(fields.length)
      for (const x of fields) if ('choices' in x) expect(x.choices.map((c) => c.value), `${f.id} to ${t}: ${x.key}`).toContain(x.value)
    }
  })
})

describe('pages for popular pairs', () => {
  it('has pairs that work, with addresses that no tool uses', () => {
    expect(pairOf.size).toBe(popular.length)
    for (const [from, to] of popular) {
      expect(canConvert(from, to), `${from} to ${to}`).toBe(true)
      expect(toolById.has(slugOf(from, to))).toBe(false)
      expect(toolFor.has(`${from}>${to}`)).toBe(false)
    }
    for (const slug of topPairs) expect(pairOf.has(slug), slug).toBe(true)
  })
  it('gives each its own text', () => {
    for (const [from, to] of popular) {
      const page = pairPage(from, to)
      expect(page.steps).toHaveLength(3)
      expect(page.questions.length, page.name).toBeGreaterThan(1)
      expect(new Set(page.questions.map(([q]) => q)).size).toBe(page.questions.length)
      expect(page.related.length).toBeGreaterThan(3)
      expect(JSON.stringify(page)).not.toMatch(/undefined|\bfile files\b|\ban? an? /)
    }
  })
  it('has something to say about the quality of every conversion', () => {
    for (const f of formats) for (const t of targetsFor(f.id)) expect(qualityOf(f.id, t).length, `${f.id} to ${t}`).toBeGreaterThan(15)
  })
  it('never prints two sides in one colour', () => {
    for (const f of formats) for (const t of targetsFor(f.id)) {
      const [a, b] = stocksFor(f.id, t)
      expect(a, `${f.id} to ${t}`).not.toBe(b)
      expect(a).toMatch(/^var\(--\w+\)$/)
    }
  })
})

describe('tools and formats together', () => {
  it('knows which files a tool takes', () => {
    expect(['a.heic', 'a.doc', 'a.odt', 'a.csv', 'a.ppt', 'a.htm', 'a.pdf', 'a.tif'].map((n) => kindOf(file(n)))).toEqual(['image', 'word', 'word', 'excel', 'powerpoint', 'html', 'pdf', 'image'])
    expect(kindOf(file('song.mp3'))).toBeNull()
    expect(kindOf(file('image', 'image/jpeg'))).toBe('image')
  })
  it('knows when the Office engine is needed', () => {
    for (const [a, b] of [['docx', 'pdf'], ['doc', 'txt'], ['csv', 'pdf'], ['pdf', 'doc'], ['emf', 'png'], ['srt', 'pdf']]) expect(needsOffice(a, b), `${a} to ${b}`).toBe(true)
    for (const [a, b] of [['docx', 'md'], ['csv', 'xlsx'], ['pdf', 'docx'], ['heic', 'jpg'], ['mp4', 'mp3'], ['doc', 'zip'], ['json', 'csv']]) expect(needsOffice(a, b), `${a} to ${b}`).toBe(false)
  })
})
