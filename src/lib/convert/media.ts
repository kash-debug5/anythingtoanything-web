import type { Options, Progress } from '../../types'
import { Cancelled, EngineDown, Remote, fetchEngine, vendor, type Made } from './engines'
import FfmpegWorker from './ffmpeg.worker?worker'

const ffmpeg = new Remote(
  () => new FfmpegWorker(),
  async (send, report) => {
    const [wasm] = await fetchEngine('ffmpeg', ['ffmpeg-core.wasm.gz'], report)
    await send({ init: true, script: vendor('ffmpeg', 'ffmpeg-core.js'), wasm }, [wasm])
  },
)

interface Stream {
  codec_type: string
  codec_name: string
  width?: number
  height?: number
  pix_fmt?: string
  sample_rate?: string
  channels?: number
  bits_per_raw_sample?: string
  bit_rate?: string
  sample_fmt?: string
  disposition?: { attached_pic?: number }
}
export interface Facts {
  video?: Stream
  audio?: Stream
  cover?: Stream
  seconds: number
  bitrate: number
}

export async function probe(file: File, progress: Progress = () => {}): Promise<Facts> {
  const { streams = [], format = {} } = JSON.parse(await ffmpeg.run<string>({ probe: file }, { starting: progress })) as { streams?: Stream[]; format?: { duration?: string; bit_rate?: string } }
  if (!streams.length) throw new Error(`“${file.name}” could not be read. It may be damaged or incomplete.`)
  const video = streams.find((s) => s.codec_type === 'video' && !s.disposition?.attached_pic)
  return { video, audio: streams.find((s) => s.codec_type === 'audio'), cover: streams.find((s) => s.disposition?.attached_pic), seconds: Number(format.duration) || 0, bitrate: Number(format.bit_rate) || 0 }
}

type Level = 'best' | 'good' | 'small'
const pick = <T,>(level: unknown, best: T, good: T, small: T): T => (level === 'small' ? small : level === 'good' ? good : best)

/** Sound types: the file ending, which codecs can move over untouched, and how to encode the rest. */
const sounds: Record<string, { copies: RegExp; encode: (q: unknown, a: Stream) => string[]; cover?: boolean; muxer?: string }> = {
  mp3: { copies: /^mp3$/, encode: (q) => ['-c:a', 'libmp3lame', '-b:a', pick(q, '320k', '192k', '128k')], cover: true },
  wav: { copies: /^pcm_(s16le|s24le|s32le|f32le)$/, encode: (_, a) => ['-c:a', deep(a) ? 'pcm_s24le' : 'pcm_s16le'] },
  aiff: { copies: /^pcm_(s16be|s24be)$/, encode: (_, a) => ['-c:a', deep(a) ? 'pcm_s24be' : 'pcm_s16be'] },
  flac: { copies: /^flac$/, encode: (_, a) => ['-c:a', 'flac', '-compression_level', '8', ...(deep(a) ? ['-sample_fmt', 's32', '-bits_per_raw_sample', '24'] : ['-sample_fmt', 's16'])], cover: true },
  m4a: { copies: /^(aac|alac)$/, encode: (q) => ['-c:a', 'aac', '-b:a', pick(q, '320k', '192k', '128k')], cover: true, muxer: 'ipod' },
  m4r: { copies: /^aac$/, encode: (q) => ['-c:a', 'aac', '-b:a', pick(q, '256k', '192k', '128k')], muxer: 'ipod' },
  aac: { copies: /^aac$/, encode: (q) => ['-c:a', 'aac', '-b:a', pick(q, '320k', '192k', '128k')], muxer: 'adts' },
  ogg: { copies: /^(vorbis|opus)$/, encode: (q) => ['-c:a', 'libvorbis', '-q:a', pick(q, '9', '6', '3')] },
  opus: { copies: /^opus$/, encode: (q) => ['-c:a', 'libopus', '-b:a', pick(q, '256k', '128k', '64k')] },
  wma: { copies: /^wmav2$/, encode: (q) => ['-c:a', 'wmav2', '-b:a', pick(q, '320k', '192k', '128k')], muxer: 'asf' },
  ac3: { copies: /^ac3$/, encode: (q) => ['-c:a', 'ac3', '-b:a', pick(q, '640k', '384k', '192k')] },
  caf: { copies: /^(alac|pcm_\w+)$/, encode: () => ['-c:a', 'alac'] },
}
const deep = (a: Stream) => Number(a.bits_per_raw_sample) > 16 || /s32|flt|dbl/.test(a.sample_fmt ?? '') && /^(pcm_(s24|s32|f32|f64)|flac|alac|wavpack|ape|tta)/.test(a.codec_name)

/** Video types: what their container can hold untouched, and how FFmpeg encodes for it. */
const h264 = (q: unknown) => ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', pick(q, '17', '21', '27'), '-pix_fmt', 'yuv420p']
const aac = (q: unknown) => ['-c:a', 'aac', '-b:a', pick(q, '256k', '192k', '128k')]
const films: Record<string, { video: RegExp; audio: RegExp; v: (q: unknown) => string[]; a: (q: unknown) => string[]; muxer?: string; extra?: string[] }> = {
  mp4: { video: /^(h264|hevc|av1|mpeg4)$/, audio: /^(aac|mp3|ac3|eac3|alac)$/, v: h264, a: aac, extra: ['-movflags', '+faststart'] },
  m4v: { video: /^(h264|hevc)$/, audio: /^(aac|ac3)$/, v: h264, a: aac, muxer: 'mp4', extra: ['-movflags', '+faststart'] },
  mov: { video: /^(h264|hevc|prores|mpeg4|mjpeg)$/, audio: /^(aac|mp3|alac|ac3|pcm_s16le|pcm_s24le|pcm_s16be)$/, v: h264, a: aac, extra: ['-movflags', '+faststart'] },
  mkv: { video: /^(h264|hevc|av1|vp8|vp9|mpeg4|mpeg2video|mjpeg|theora|prores)$/, audio: /^(aac|mp3|ac3|eac3|opus|vorbis|flac|dts|pcm_s16le|pcm_s24le)$/, v: h264, a: aac, muxer: 'matroska' },
  webm: { video: /^(vp8|vp9|av1)$/, audio: /^(opus|vorbis)$/, v: (q) => ['-c:v', 'libvpx-vp9', '-crf', pick(q, '20', '29', '37'), '-b:v', '0', '-deadline', 'realtime', '-cpu-used', '6', '-row-mt', '1'], a: (q) => ['-c:a', 'libopus', '-b:a', pick(q, '192k', '128k', '96k')] },
  avi: { video: /^(mpeg4|msmpeg4v3|mjpeg)$/, audio: /^(mp3|ac3|pcm_s16le)$/, v: (q) => ['-c:v', 'mpeg4', '-vtag', 'XVID', '-q:v', pick(q, '2', '4', '8')], a: (q) => ['-c:a', 'libmp3lame', '-b:a', pick(q, '320k', '192k', '128k')] },
  wmv: { video: /^(wmv1|wmv2|wmv3|vc1)$/, audio: /^(wmav1|wmav2)$/, v: (q) => ['-c:v', 'wmv2', '-q:v', pick(q, '2', '4', '8')], a: (q) => ['-c:a', 'wmav2', '-b:a', pick(q, '256k', '192k', '128k')], muxer: 'asf' },
  flv: { video: /^(h264|flv1)$/, audio: /^(aac|mp3)$/, v: h264, a: (q) => [...aac(q), '-ar', '44100'] },
  mpg: { video: /^(mpeg1video|mpeg2video)$/, audio: /^(mp2|mp3|ac3)$/, v: (q) => ['-c:v', 'mpeg2video', '-q:v', pick(q, '2', '4', '8'), '-pix_fmt', 'yuv420p'], a: () => ['-c:a', 'mp2', '-b:a', '320k', '-ar', '48000', '-ac', '2'], muxer: 'vob' },
  ts: { video: /^(h264|hevc|mpeg2video)$/, audio: /^(aac|mp3|ac3|mp2)$/, v: h264, a: aac, muxer: 'mpegts' },
  '3gp': { video: /^(h264|h263|mpeg4)$/, audio: /^(aac|amr_nb)$/, v: h264, a: aac, muxer: '3gp' },
  ogv: { video: /^theora$/, audio: /^(vorbis|opus)$/, v: (q) => ['-c:v', 'libtheora', '-q:v', pick(q, '9', '7', '4'), '-pix_fmt', 'yuv420p'], a: (q) => ['-c:a', 'libvorbis', '-q:a', pick(q, '8', '5', '3')], muxer: 'ogg' },
}
export const isSound = (to: string) => to in sounds
export const isFilm = (to: string) => to in films

const cut = (o: Options) => {
  const start = Number(o.start) || 0
  const length = Number(o.length) || 0
  return [...(start > 0 ? ['-ss', String(start)] : []), ...(length > 0 ? ['-t', String(length)] : [])]
}
const run = (file: File, args: string[], progress: Progress, label: string) => ffmpeg.run<Made[]>({ files: [file], args }, { progress: (f) => progress(0.1 + f * 0.9, label), limit: 300_000 })

export async function toSound(file: File, to: string, o: Options, progress: Progress): Promise<{ made: Made[]; note?: string }> {
  const { audio, cover, seconds } = await probe(file, (f, l) => progress(f * 0.1, l))
  if (!audio) throw new Error(`“${file.name}” has no sound in it.`)
  const type = sounds[to]
  const trim = cut(o)
  const same = type.copies.test(audio.codec_name) && (o.quality ?? 'best') === 'best' && !Number(o.start)
  const ring = to === 'm4r' && seconds > 40 && !Number(o.length)
  const input = `/in/0${/\.\w+$/.exec(file.name)?.[0] ?? ''}`
  const args = [
    ...trim, '-i', input, '-map', '0:a:0', ...(ring ? ['-t', '40'] : []),
    ...(cover && type.cover ? ['-map', '0:v:0', '-c:v', 'copy', '-disposition:v:0', 'attached_pic'] : ['-vn']),
    '-map_metadata', '0', ...(same ? ['-c:a', 'copy'] : type.encode(o.quality, audio)),
    ...(to === 'mp3' ? ['-id3v2_version', '3'] : []), ...(type.muxer ? ['-f', type.muxer] : []), `/out/file.${to}`,
  ]
  const made = await run(file, args, progress, 'Converting the sound')
  const note = [same && !/^pcm/.test(audio.codec_name) && 'The sound was copied without encoding it again, so nothing was lost.', ring && 'Phone ringtones can be 40 seconds at most, so the first 40 were used. Set a start time to choose another part.'].filter(Boolean).join(' ')
  return { made, note: note || undefined }
}

/** Phones and browsers of today, and computers of the last ten years, play these without extra software. */
const common = /^(h264|vp8|vp9|mpeg4|mpeg2video|theora|wmv2)$/

export async function toFilm(file: File, to: string, o: Options, progress: Progress): Promise<{ made: Made[]; note?: string }> {
  const facts = await probe(file, (f, l) => progress(f * 0.1, l))
  const { video, audio, seconds } = facts
  if (!video) throw new Error(`“${file.name}” has no picture in it. Convert it to a sound type instead, such as MP3.`)
  const type = films[to]
  const level = (o.quality ?? 'best') as Level
  const height = Number(o.height) || 0
  const smaller = height > 0 && Math.min(video.width!, video.height!) > height
  // A copy can only start at a key frame, which may be seconds away from the start that was asked for.
  const copyVideo = level === 'best' && !smaller && !Number(o.start) && type.video.test(video.codec_name) && (common.test(video.codec_name) || !o.everywhere)
  const copyAudio = !audio || (level === 'best' && !Number(o.start) && type.audio.test(audio.codec_name))
  const trim = cut(o)
  const input = `/in/0${/\.\w+$/.exec(file.name)?.[0] ?? ''}`
  if (!copyVideo && !trim.length) {
    const fast = await import('./fastvideo').then((m) => m.fastVideo(file, to, { level, height: smaller ? height : 0, facts }, (f) => progress(0.1 + f * 0.9, 'Converting the video'))).catch((e) => (console.info('Device encoder not used:', e), null))
    // The device's encoder is trusted only after a look at what it made.
    const now = fast && (await probe(new File([fast], `file.${to}`)).catch(() => null))
    if (fast && now?.video && Boolean(now.audio) === Boolean(audio) && Math.abs(now.seconds - seconds) < 0.5 + seconds * 0.02) return { made: [{ name: `file.${to}`, data: fast }] }
  }
  // Frame sizes must be even. The shorter side is what people call 720p, whichever way the phone was held.
  const scale = smaller ? `scale='if(gt(iw,ih),-2,${height})':'if(gt(iw,ih),${height},-2)':flags=lanczos` : 'scale=trunc(iw/2)*2:trunc(ih/2)*2'
  const args = (copy: boolean) => [
    ...(copy && copyVideo ? ['-fflags', '+genpts'] : []), ...trim, '-i', input, '-map', '0:v:0', ...(audio ? ['-map', '0:a:0'] : []), '-map_metadata', '0',
    ...(copy && copyVideo ? ['-c:v', 'copy', ...(video.codec_name === 'hevc' && /^(mp4|mov|m4v)$/.test(to) ? ['-tag:v', 'hvc1'] : [])] : [...type.v(level), '-vf', scale]),
    ...(audio ? (copy && copyAudio ? ['-c:a', 'copy'] : type.a(level)) : []),
    ...(type.extra ?? []), '-max_muxing_queue_size', '2048', ...(type.muxer ? ['-f', type.muxer] : []), `/out/file.${to}`,
  ]
  let copied = copyVideo
  const made = await run(file, args(true), progress, copyVideo ? 'Moving the video over' : 'Converting the video').catch((e) => {
    // Some files have streams that only their own container can hold, for example without time stamps.
    if (!copyVideo && !copyAudio) throw e
    if (e instanceof Cancelled || e instanceof EngineDown) throw e
    copied = false
    return run(file, args(false), progress, 'Converting the video')
  })
  const note = copied
    ? `The picture was copied without encoding it again, so the quality is exactly the same.${common.test(video.codec_name) ? '' : ` It uses ${video.codec_name.toUpperCase()}, which some older devices cannot play. If yours cannot, go back and turn on “Play on any device”.`}`
    : undefined
  return { made, note }
}

/** Moving pictures: GIF, APNG and WebP, from one to another or to video. Every frame keeps its own time. */
export async function animate(file: File, from: string, to: string, progress: Progress): Promise<Uint8Array<ArrayBuffer>> {
  let files = [file]
  let input = ['-i', `/in/0.${from}`]
  if (from === 'webp') {
    // FFmpeg cannot open moving WebP, so its frames are unpacked first, without loss.
    const { convertImage } = await import('./magick')
    const frames = await convertImage(file, { from, to: 'png', quality: 100, side: 0, details: false, back: '#ffffff', every: true }, (f, l) => progress(f * 0.4, l))
    if (frames.length < 2) throw new Error(`“${file.name}” does not move, so it cannot become a video or an animation.`)
    files = frames.map((f, i) => new File([f.data], `${i}.png`))
    const wait = (f: Made) => (Math.max(20, f.delay || 100) / 1000).toFixed(3)
    files.push(new File([`ffconcat version 1.0\n${frames.map((f, i) => `file /in/${i}.png\nduration ${wait(f)}`).join('\n')}\n`], 'list.txt'))
    input = ['-f', 'concat', '-safe', '0', '-i', `/in/${frames.length}.txt`]
  } else files = [new File([file], `0.${from}`)]
  const film = films[to]
  const even = 'pad=ceil(iw/2)*2:ceil(ih/2)*2:color=white'
  const args = film
    ? // Video has no see-through parts, so white goes behind them.
      [...input, '-filter_complex', `[0:v:0]format=rgba,split[a][b];[a]drawbox=c=white:t=fill:replace=1[c];[c][b]overlay=format=auto,${even},format=yuv420p[v]`, '-map', '[v]', '-fps_mode', 'vfr', ...film.v('best'), ...(film.extra ?? []), ...(film.muxer ? ['-f', film.muxer] : []), `/out/file.${to}`]
    : to === 'gif'
      ? [...input, '-filter_complex', '[0:v:0]format=rgba,split[a][b];[a]palettegen=reserve_transparent=1[p];[b][p]paletteuse=dither=sierra2_4a[v]', '-map', '[v]', '-fps_mode', 'vfr', '-loop', '0', '/out/file.gif']
      : to === 'webp'
        ? [...input, '-vf', 'format=rgba', '-c:v', 'libwebp_anim', '-lossless', '1', '-fps_mode', 'vfr', '-loop', '0', '/out/file.webp']
        : [...input, '-vf', 'format=rgba', '-fps_mode', 'vfr', '-plays', '0', '-f', 'apng', '/out/file.apng']
  const [made] = await ffmpeg.run<Made[]>({ files, args }, { progress: (f) => progress(0.4 + f * 0.6, 'Drawing the frames'), starting: (f, l) => progress(f * 0.4, l), limit: 300_000 })
  return made.data
}

export async function toMoving(file: File, to: string, o: Options, progress: Progress): Promise<Made[]> {
  const { video } = await probe(file, (f, l) => progress(f * 0.1, l))
  if (!video) throw new Error(`“${file.name}” has no picture in it.`)
  const width = Number(o.width) || 0
  const size = width ? `,scale='min(${width},iw)':-2:flags=lanczos` : ''
  const input = `/in/0${/\.\w+$/.exec(file.name)?.[0] ?? ''}`
  const fps = `fps=${Number(o.fps) || 15}`
  const source = [...cut(o), '-i', input]
  const label = 'Drawing the frames'
  if (to === 'gif') {
    // Each GIF gets its own 256 colours, chosen from the parts that move. Two rounds, so that no frame has to wait in memory.
    const [palette] = await ffmpeg.run<Made[]>({ files: [file], args: [...source, '-map', '0:v:0', '-vf', `${fps}${size},palettegen=stats_mode=diff`, '/out/colours.png'] }, { progress: (f) => progress(0.1 + f * 0.35, label), limit: 300_000 })
    return ffmpeg.run<Made[]>({ files: [file, new File([palette.data], 'colours.png')], args: [...source, '-i', '/in/1.png', '-filter_complex', `[0:v:0]${fps}${size}[a];[a][1:v]paletteuse=dither=sierra2_4a:diff_mode=rectangle`, '-loop', '0', '/out/file.gif'] }, { progress: (f) => progress(0.45 + f * 0.55, label), limit: 300_000 })
  }
  const args =
    to === 'apng'
      ? [...source, '-map', '0:v:0', '-vf', `${fps}${size}`, '-plays', '0', '-f', 'apng', '/out/file.apng']
      : [...source, '-map', '0:v:0', '-vf', `${fps}${size}`, '-c:v', 'libwebp_anim', '-q:v', '88', '-compression_level', '3', '-loop', '0', '-an', '/out/file.webp']
  return run(file, args, progress, label)
}

export async function toFrames(file: File, to: string, o: Options, progress: Progress): Promise<Made[]> {
  const { video } = await probe(file, (f, l) => progress(f * 0.1, l))
  if (!video) throw new Error(`“${file.name}” has no picture in it.`)
  const gap = Number(o.gap) || 1
  const input = `/in/0${/\.\w+$/.exec(file.name)?.[0] ?? ''}`
  // Keep the first frame of each step. Full colour detail, and the least JPEG loss there is.
  const args = [...cut(o), '-i', input, '-map', '0:v:0', '-vf', `select='isnan(prev_selected_t)+gte(t-prev_selected_t,${gap}-0.001)'`, '-fps_mode', 'vfr', ...(to === 'jpg' ? ['-q:v', '1', '-qmin', '1', '-pix_fmt', 'yuvj444p'] : []), `/out/%05d.${to}`]
  return run(file, args, progress, 'Saving the frames')
}

/** Sound with a still picture: its own cover, or a plain card with its name. */
export async function soundToFilm(file: File, to: string, progress: Progress): Promise<Made[]> {
  const { audio, cover, seconds } = await probe(file, (f, l) => progress(f * 0.1, l))
  if (!audio) throw new Error(`“${file.name}” has no sound in it.`)
  const type = films[to]
  const copy = type.audio.test(audio.codec_name)
  const input = `/in/0${/\.\w+$/.exec(file.name)?.[0] ?? ''}`
  let picture: Blob | undefined
  if (cover) picture = await ffmpeg.run<Made[]>({ files: [file], args: ['-i', input, '-map', '0:v:0', '-frames:v', '1', '/out/cover.png'] }, {}).then(([m]) => m && new Blob([m.data]), () => undefined)
  if (!picture) {
    const canvas = new OffscreenCanvas(1280, 720)
    const c = canvas.getContext('2d')!
    c.fillStyle = '#15173a'
    c.fillRect(0, 0, 1280, 720)
    c.fillStyle = '#ffffff'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    const name = file.name.replace(/\.[^.]+$/, '')
    let size = 72
    do c.font = `700 ${size}px Bricolage Grotesque, system-ui, sans-serif`
    while (c.measureText(name).width > 1100 && (size -= 4) > 24)
    c.fillText(name, 640, 360, 1160)
    picture = await canvas.convertToBlob({ type: 'image/png' })
  }
  const args = ['-loop', '1', '-framerate', '2', '-i', '/in/1.png', '-i', input, '-map', '0:v:0', '-map', '1:a:0', ...type.v('best'), '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', ...(/libx264/.test(type.v('best').join()) ? ['-tune', 'stillimage'] : []), ...(copy ? ['-c:a', 'copy'] : type.a('best')), '-shortest',
    // Encoded sound arrives late, and the picture would run on for seconds after it.
    ...(!copy && seconds ? ['-t', seconds.toFixed(3)] : []), ...(type.extra ?? []), ...(type.muxer ? ['-f', type.muxer] : []), `/out/file.${to}`]
  return ffmpeg.run<Made[]>({ files: [file, new File([picture], 'cover.png')], args }, { progress: (f) => progress(0.1 + f * 0.9, 'Building the video'), limit: 300_000 })
}
