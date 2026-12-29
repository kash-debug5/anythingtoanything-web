import { formatById, formatOfName } from '../data/formats'

/* A small picture of a file, for lists and results. Null where there is nothing to see. */

const seen = new WeakMap<Blob, Promise<string | null>>()

const shows = async (url: string) => {
  const image = new Image()
  image.src = url
  await image.decode()
  return url
}

async function developed(file: File, from: string) {
  const { thumbnailOf } = await import('./convert/pictures')
  return URL.createObjectURL(await thumbnailOf(file, from))
}

/** One frame of a video, where the browser can play it. */
async function frame(file: File) {
  const video = document.createElement('video')
  const url = URL.createObjectURL(file)
  video.muted = video.playsInline = true
  video.preload = 'auto'
  video.src = url
  const until = (event: string) =>
    new Promise<void>((yes, no) => {
      video.addEventListener(event, () => yes(), { once: true })
      video.addEventListener('error', () => no(new Error('Cannot play')), { once: true })
      setTimeout(() => no(new Error('Too slow')), 8000)
    })
  try {
    await until('loadeddata')
    const there = until('seeked')
    video.currentTime = Math.min(1, (video.duration || 0) / 4)
    await there
    const k = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight))
    const canvas = document.createElement('canvas')
    ;[canvas.width, canvas.height] = [Math.round(video.videoWidth * k), Math.round(video.videoHeight * k)]
    if (!canvas.width) return null
    canvas.getContext('2d')!.drawImage(video, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', 0.85)
  } finally {
    video.removeAttribute('src')
    video.load()
    URL.revokeObjectURL(url)
  }
}

export function previewOf(file: File, from: string | null = formatOfName(file.name)): Promise<string | null> {
  const known = seen.get(file)
  if (known) return known
  const group = from ? formatById.get(from)?.group : file.type.startsWith('image/') ? 'image' : null
  const made =
    group === 'video' ? frame(file)
    : group === 'image' && from !== 'emf' ? shows(URL.createObjectURL(from === 'svg' ? new Blob([file], { type: 'image/svg+xml' }) : file)).catch(() => developed(file, from ?? 'heic'))
    : Promise.resolve(null)
  const safe = made.catch(() => null)
  seen.set(file, safe)
  return safe
}
