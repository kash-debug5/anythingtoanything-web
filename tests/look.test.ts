import { describe, expect, it } from 'vitest'
import { cube, look, needsCare, ordinary } from '../src/lib/convert/look'
import { profileOf } from '../src/lib/engine/icc'

const hd = { codec_name: 'h264', width: 1920, height: 1080, pix_fmt: 'yuv420p', color_space: 'bt709' }
const phone = { ...hd, codec_name: 'hevc', pix_fmt: 'yuv420p10le', color_space: 'bt2020nc', color_transfer: 'arib-std-b67', color_primaries: 'bt2020' }

describe('how a film looks after encoding', () => {
  it('leaves ordinary HD film alone', () => {
    expect(needsCare(hd)).toBe(false)
    const { filters, files } = look(hd, 'film')
    expect(files).toEqual([])
    expect(filters).toContain('in_color_matrix=bt709:out_color_matrix=bt709')
    expect(filters).not.toMatch(/bwdif|lut3d|sar/)
  })
  it('mixes colours anew when HD film becomes small, or a JPG', () => {
    expect(look(hd, 'film', { height: 480 }).filters).toContain('in_color_matrix=bt709:out_color_matrix=smpte170m')
    expect(look(hd, 'jpg').filters).toContain('out_color_matrix=smpte170m:out_range=pc')
  })
  it('turns HDR into ordinary colours', () => {
    expect(needsCare(phone)).toBe(true)
    const { filters, files } = look(phone, 'rgb', { at: 2 })
    expect(filters).toContain('lut3d=file=/in/2.cube')
    expect(files).toHaveLength(1)
  })
  it('unsqueezes discs and removes the combs of interlaced film', () => {
    const disc = { codec_name: 'mpeg2video', width: 720, height: 576, sample_aspect_ratio: '64:45', field_order: 'tt', color_space: 'bt470bg' }
    expect(look(disc, 'film').filters).toMatch(/^bwdif=.*iw\*sar.*setsar=1/)
    expect(needsCare({ ...disc, sample_aspect_ratio: '1:1', field_order: 'progressive' })).toBe(false)
  })
})

describe('HDR colours on an ordinary screen', () => {
  const grey = (v: number, t: string) => ordinary([v, v, v], t)
  it.each(['arib-std-b67', 'smpte2084'])('keeps greys grey, and brighter stays brighter (%s)', (t) => {
    let last = -1
    for (let i = 0; i <= 40; i++) {
      const [r, g, b] = grey(i / 40, t)
      expect(Math.max(r, g, b) - Math.min(r, g, b)).toBeLessThan(0.004)
      expect(g).toBeGreaterThanOrEqual(last)
      last = g
    }
    expect(grey(0, t)[0]).toBe(0)
    expect(grey(1, t)[0]).toBeGreaterThan(0.99)
  })
  it('keeps paper bright', () => {
    // 75 % in HLG and 58 % in PQ stand for white paper.
    expect(grey(0.75, 'arib-std-b67')[0] * 255).toBeGreaterThan(222)
    expect(grey(0.58, 'smpte2084')[0] * 255).toBeGreaterThan(222)
  })
  it('writes a table FFmpeg can read', () => {
    const lines = cube('smpte2084', 5).trim().split('\n')
    expect(lines[0]).toBe('LUT_3D_SIZE 5')
    expect(lines).toHaveLength(1 + 125)
    expect(lines.slice(1).every((l) => l.split(' ').every((n) => +n >= 0 && +n <= 1))).toBe(true)
  })
})

describe('colour profiles in photos', () => {
  const profile = new Uint8Array(200).map((_, i) => i)
  profile.set(new TextEncoder().encode('RGB '), 16)
  profile.set(new TextEncoder().encode('acsp'), 36)
  const segment = (n: number, of: number, part: Uint8Array) => [0xff, 0xe2, 0, part.length + 16, ...new TextEncoder().encode('ICC_PROFILE'), 0, n, of, ...part]
  it('puts the pieces of a long profile in order', () => {
    const jpg = Uint8Array.from([0xff, 0xd8, ...segment(2, 2, profile.subarray(120)), ...segment(1, 2, profile.subarray(0, 120)), 0xff, 0xda, 0, 0, 0, 0])
    expect(profileOf(jpg)).toEqual(profile)
  })
  it('finds none where there is none', () => {
    expect(profileOf(Uint8Array.from([0xff, 0xd8, 0xff, 0xda, 0, 0, 0, 0]))).toBeNull()
  })
})
