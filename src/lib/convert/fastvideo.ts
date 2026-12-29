import type { Facts } from './media'

const kinds: Record<string, 'Mp4OutputFormat' | 'MovOutputFormat' | 'MkvOutputFormat' | 'WebMOutputFormat'> = { mp4: 'Mp4OutputFormat', m4v: 'Mp4OutputFormat', mov: 'MovOutputFormat', mkv: 'MkvOutputFormat', webm: 'WebMOutputFormat' }

/** How many bits a second the new video needs to look like the old one, given how well the old codec packs. */
function bitrate({ video, audio, bitrate, seconds }: Facts, size: number, level: string, to: string, height: number) {
  const { width: w = 1280, height: h = 720 } = video!
  const old = Number(video!.bit_rate) || (bitrate || (size * 8) / Math.max(1, seconds)) - (Number(audio?.bit_rate) || 0)
  const packs = /^(hevc|av1|vp9)$/.test(video!.codec_name) ? 1.9 : 1.25
  const k = height ? (height / Math.min(w, h)) ** 2 : 1
  const pixels = w * h * k
  const floor = pixels * 30 * 0.06
  const best = Math.min(pixels * 60 * 0.35, Math.max(floor * 1.6, old * packs * k))
  return Math.round((level === 'best' ? best : level === 'good' ? Math.max(floor, best * 0.55) : Math.max(floor * 0.5, best * 0.25)) * (to === 'webm' && level !== 'best' ? 0.8 : 1))
}

/** Encodes with the device's own video chip. Returns null where the browser cannot read or write what is needed. */
export async function fastVideo(file: File, to: string, { level, height, facts }: { level: string; height: number; facts: Facts }, progress: (f: number) => void): Promise<Uint8Array<ArrayBuffer> | null> {
  if (!(to in kinds) || typeof VideoEncoder === 'undefined') return null
  const m = await import('mediabunny')
  const input = new m.Input({ formats: m.ALL_FORMATS, source: new m.BlobSource(file) })
  try {
    if (!(await input.canRead())) return null
    const track = await input.getPrimaryVideoTrack()
    if (!track || !(await track.canDecode())) return null
    const audio = await input.getPrimaryAudioTrack()
    if (audio ? !(await audio.canDecode()) : facts.audio) return null
    const { width: w = 1280, height: h = 720 } = facts.video!
    const k = height ? height / Math.min(w, h) : 1
    const even = (n: number) => Math.round((n * k) / 2) * 2
    const rate = bitrate(facts, file.size, level, to, height)
    const codecs: ('avc' | 'vp9' | 'av1' | 'vp8')[] = to === 'webm' ? ['vp9', 'av1', 'vp8'] : ['avc']
    const codec = await m.getFirstEncodableVideoCodec(codecs, { width: even(w), height: even(h), bitrate: rate })
    if (!codec) return null
    const sound = to === 'webm' ? 'opus' : 'aac'
    const loud = level === 'best' ? 256_000 : level === 'good' ? 192_000 : 128_000
    // Surround sound stays surround. Where the browser cannot write that, FFmpeg does the job.
    const holds = () => m.canEncodeAudio(sound, { numberOfChannels: facts.audio?.channels || 2, bitrate: loud })
    if (audio && !(await holds())) {
      if (sound === 'opus') return null
      const { registerAacEncoder } = await import('@mediabunny/aac-encoder')
      registerAacEncoder()
      if (!(await holds())) return null
    }
    const target = new m.BufferTarget()
    const format = to === 'webm' || to === 'mkv' ? new m[kinds[to] as 'WebMOutputFormat']() : new m[kinds[to] as 'Mp4OutputFormat']({ fastStart: 'in-memory' })
    const output = new m.Output({ format, target })
    const job = await m.Conversion.init({
      input,
      output,
      tracks: 'primary',
      video: { codec, bitrate: rate, forceTranscode: true, ...(height ? { width: even(w), height: even(h), fit: 'fill' as const } : {}), hardwareAcceleration: 'no-preference' },
      audio: { codec: sound, bitrate: loud },
      showWarnings: false,
    })
    if (!job.isValid || job.discardedTracks.some((t) => t.track === track || t.track === audio)) return null
    job.onProgress = progress
    await job.execute()
    return target.buffer ? new Uint8Array(target.buffer) : null
  } finally {
    input.dispose()
  }
}
