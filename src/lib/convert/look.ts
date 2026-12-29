/* Keeps a film looking the same when it is encoded again: its colours, its shape and its lines.
   Phones film in HDR, discs hold squeezed and interlaced pictures, and HD and older video mix colours differently. */

export interface Picture {
  width?: number
  height?: number
  codec_name: string
  pix_fmt?: string
  color_space?: string
  color_transfer?: string
  color_primaries?: string
  sample_aspect_ratio?: string
  field_order?: string
}

export const isHdr = (v: Picture) => /^(arib-std-b67|smpte2084)$/.test(v.color_transfer ?? '')
const wide = (v: Picture) => isHdr(v) || v.color_primaries === 'bt2020'
const laced = (v: Picture) => /^(tt|bb|tb|bt)$/.test(v.field_order ?? '')
function squeezed(v: Picture) {
  const [a, b] = (v.sample_aspect_ratio ?? '1:1').split(':').map(Number)
  return a > 0 && b > 0 && Math.abs(a / b - 1) > 0.01
}
/** How HD and older video turn colours into numbers. Players guess by height where a file does not say. */
const byHeight = (w = 0, h = 0) => (h >= 720 || w >= 1280 ? 'bt709' : 'smpte170m')
const known = /^(bt709|smpte170m|bt470bg|smpte240m|fcc)$/
const exact = 'flags=lanczos+accurate_rnd+full_chroma_int'

/** True when the picture needs work that the browser's own encoder does not do. It also reads small video without colour facts as if it were HD. */
export const needsCare = (v: Picture) => wide(v) || laced(v) || squeezed(v) || (!known.test(v.color_space ?? '') && byHeight(v.width, v.height) !== 'bt709')

/** The filters between reading a film and writing it again. `size` is what goes in the scale filter; `first` runs before the slow parts. */
export function look(v: Picture, to: 'film' | 'jpg' | 'rgb', { size = '', first = '', height = 0, at = 1 } = {}): { filters: string; files: File[] } {
  const rgb = /^(gbr|rgb|bgr|pal|[ab]*rgb|0rgb)/.test(v.pix_fmt ?? '')
  const from = v.color_space && known.test(v.color_space) ? v.color_space : byHeight(v.width, v.height)
  const k = height ? height / Math.min(v.width ?? height, v.height ?? height) : 1
  const matrix = to === 'jpg' ? 'smpte170m' : byHeight((v.width ?? 0) * k, (v.height ?? 0) * k)
  const read = wide(v) ? ':in_color_matrix=bt2020' : rgb ? '' : `:in_color_matrix=${from}`
  const write = to === 'rgb' ? '' : `:out_color_matrix=${matrix}:out_range=${to === 'jpg' ? 'pc' : 'tv'}`
  const start = size || 'iw:ih'
  const steps = [
    laced(v) && 'bwdif=mode=send_frame:deint=interlaced',
    first,
    squeezed(v) && `scale='trunc(iw*sar/2)*2':ih:${exact},setsar=1`,
    ...(wide(v)
      ? [`scale=${start}${read}:${exact},format=gbrp10le,lut3d=file=/in/${at}.cube:interp=tetrahedral`, to === 'rgb' ? 'format=gbrp' : `scale=iw:ih${write}:${exact}`]
      : [`scale=${start}${read}${write}:${exact}`, to === 'rgb' && 'format=gbrp']),
    to === 'jpg' ? 'format=yuvj444p' : to === 'film' && 'format=yuv420p',
    to === 'film' && `setparams=colorspace=${matrix}:color_primaries=bt709:color_trc=bt709:range=tv`,
  ]
  return { filters: steps.filter(Boolean).join(','), files: wide(v) ? [new File([cube(v.color_transfer ?? '')], 'colours.cube')] : [] }
}

/** The white of paper in HDR film, in candela per square metre. Lamps and the sun go above it. */
const white = 203

/** The light that a colour code stands for, with paper white as 1. */
export function light(code: [number, number, number], transfer: string): [number, number, number] {
  if (transfer === 'smpte2084') {
    return code.map((e) => {
      const p = e ** (1 / 78.84375)
      return ((Math.max(p - 0.8359375, 0) / (18.8515625 - 18.6875 * p)) ** (1 / 0.1593017578125) * 10000) / white
    }) as [number, number, number]
  }
  if (transfer === 'arib-std-b67') {
    const scene = code.map((e) => (e <= 0.5 ? (e * e) / 3 : (Math.exp((e - 0.55991073) / 0.17883277) + 0.28466892) / 12))
    const sum = 0.2627 * scene[0] + 0.678 * scene[1] + 0.0593 * scene[2]
    return scene.map((e) => (e * sum ** 0.2 * 1000) / white) as [number, number, number]
  }
  return code.map((e) => e ** 2.2) as [number, number, number]
}

/** Light up to `knee` stays as it is. Brighter light is pressed together, so that clouds and lamps keep their shape. */
function press(x: number, knee = 0.6, peak = 1000 / white) {
  if (x <= knee) return x
  const a = (-knee * knee * (peak - 1)) / (knee * knee - 2 * knee + peak)
  const b = (knee * knee - 2 * knee * peak + peak) / (peak - 1)
  return ((b * b + 2 * b * knee + knee * knee) / (b - a)) * ((x + a) / (x + b))
}

/** One HDR or wide colour, as an ordinary screen can show it. */
export function ordinary(code: [number, number, number], transfer: string): [number, number, number] {
  let [r, g, b] = light(code, transfer)
  const top = Math.max(r, g, b)
  if (top > 0) {
    const f = press(top) / top
    ;[r, g, b] = [r * f, g * f, b * f]
  }
  const now = [1.6605 * r - 0.5876 * g - 0.0728 * b, -0.1246 * r + 1.1329 * g - 0.0083 * b, -0.0182 * r - 0.1006 * g + 1.1187 * b]
  // A colour that the screen cannot make moves towards grey of the same brightness, instead of losing one part of it.
  const grey = 0.2126 * now[0] + 0.7152 * now[1] + 0.0722 * now[2]
  const low = Math.min(...now)
  const t = low < 0 && grey > 0 ? grey / (grey - low) : 1
  return now.map((c) => Math.min(1, Math.max(0, grey + t * (c - grey))) ** (1 / 2.2)) as [number, number, number]
}

/** A table of colours that FFmpeg can apply quickly. */
export function cube(transfer: string, n = 33): string {
  const lines = [`LUT_3D_SIZE ${n}`]
  for (let b = 0; b < n; b++) for (let g = 0; g < n; g++) for (let r = 0; r < n; r++) lines.push(ordinary([r / (n - 1), g / (n - 1), b / (n - 1)], transfer).map((c) => c.toFixed(5)).join(' '))
  return lines.join('\n') + '\n'
}
