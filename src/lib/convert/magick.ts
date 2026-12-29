import type { Progress } from '../../types'
import { Remote, fetchEngine, type Made } from './engines'
import MagickWorker from './magick.worker?worker'
import type { ImageJob } from './magick.worker'

const magick = new Remote(
  () => new MagickWorker(),
  async (send, report) => {
    const [[wasm], print] = await Promise.all([
      fetchEngine('magick', ['magick.wasm.gz'], report),
      fetch(`${import.meta.env.BASE_URL}vendor/pdfjs/iccs/CGATS001Compat-v2-micro.icc`).then((r) => r.arrayBuffer()),
    ])
    await send({ init: true, wasm, print }, [wasm, print])
  },
)

/** Converts one picture with ImageMagick. Several come back when the file holds several pages or frames. */
export async function convertImage(file: Blob, job: Omit<ImageJob, 'bytes'>, progress: Progress): Promise<Made[]> {
  const bytes = await file.arrayBuffer()
  return magick.run<Made[]>({ ...job, bytes } satisfies ImageJob, { transfer: [bytes], starting: (f, l) => progress(f * 0.5, l) })
}
