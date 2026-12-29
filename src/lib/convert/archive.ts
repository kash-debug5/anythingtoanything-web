import type { Progress } from '../../types'
import ArchiveWorker from './archive.worker?worker'
import { Remote, fetchEngine, type Made } from './engines'

const archive = new Remote(
  () => new ArchiveWorker(),
  async (send, report) => {
    const [wasm] = await fetchEngine('sevenzip', ['7zz.wasm.gz'], report)
    await send({ init: true, wasm }, [wasm])
  },
)

/** Unpacks an archive and packs its files again as another type. */
export const convertArchive = async (file: File, from: string, to: string, progress: Progress, password = '') => (await archive.run<Made>({ file, from, to, password }, { progress, starting: progress })).data
