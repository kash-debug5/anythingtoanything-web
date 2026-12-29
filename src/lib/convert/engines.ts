import type { Progress } from '../../types'
import { bytes } from '../format'

declare const __ENGINES__: Record<'office' | 'ffmpeg' | 'magick' | 'sevenzip', string>
export type EngineName = keyof typeof __ENGINES__

/** What each engine is for, and about how much it downloads the first time. */
const about: Record<EngineName, { name: string; bytes: number }> = {
  office: { name: 'Office engine', bytes: 78e6 },
  ffmpeg: { name: 'audio and video engine', bytes: 12.3e6 },
  magick: { name: 'image engine', bytes: 5.5e6 },
  sevenzip: { name: 'archive engine', bytes: 0.7e6 },
}

export const vendor = (engine: EngineName, file: string) => new URL(`${import.meta.env.BASE_URL}vendor/${engine}-${__ENGINES__[engine]}/${file}`, location.href).href

/** Unpacks gzip data. Some web servers have already done it for files that end in .gz, so the bytes decide. */
async function unpacked(stream: ReadableStream<Uint8Array<ArrayBuffer>>) {
  const reader = stream.getReader()
  const { value: first } = await reader.read()
  const whole = new ReadableStream<Uint8Array<ArrayBuffer>>({
    start: (out) => (first ? out.enqueue(first) : out.close()),
    async pull(out) {
      const { done, value } = await reader.read()
      if (done) out.close()
      else out.enqueue(value)
    },
  })
  return first?.[0] === 0x1f && first[1] === 0x8b ? whole.pipeThrough(new DecompressionStream('gzip')) : whole
}

/** Fetches an engine's packed files, reporting one total, and unpacks them. */
export async function fetchEngine(engine: EngineName, files: string[], report: Progress): Promise<ArrayBuffer[]> {
  const total = about[engine].bytes
  let got = 0
  const cached = (await Promise.all(files.map((f) => ('caches' in self ? caches.match(vendor(engine, f), { ignoreVary: true }) : undefined)))).every(Boolean)
  const label = cached ? `Starting the ${about[engine].name}` : `Getting the ${about[engine].name}: ${bytes(total)}, first time only`
  report(0, label)
  const out = await Promise.all(
    files.map(async (file) => {
      const response = await fetch(vendor(engine, file))
      if (!response.ok || !response.body) throw new Error(`Failed to fetch the ${about[engine].name}`)
      const counted = response.body.pipeThrough(
        new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
          transform(chunk, out) {
            got += chunk.length
            report(Math.min(0.98, got / total), label)
            out.enqueue(chunk)
          },
        }),
      )
      return new Response(await unpacked(counted)).arrayBuffer()
    }),
  )
  void dropOld(engine)
  return out
}

/** Older versions of an engine stay in the browser's cache until a newer one has arrived. */
async function dropOld(engine: EngineName) {
  if (!('caches' in self)) return
  const now = `/vendor/${engine}-${__ENGINES__[engine]}/`
  const cache = await caches.open('ata-runtime-1')
  for (const { url } of await cache.keys()) if (url.includes(`/vendor/${engine}-`) && !url.includes(now)) await cache.delete(url)
}

type Reply = { id: number; ok?: unknown; error?: string; progress?: [number, string?] }

/** Thrown when an engine cannot run at all here. The file is fine, so a simpler way may still work. */
export class EngineDown extends Error {
  name = 'EngineDown'
}
/** Thrown when the person pressed Cancel. */
export class Cancelled extends Error {
  name = 'Cancelled'
}
const all = new Set<Remote>()
/** Stops whatever is running, at once. The next job starts its engine again. */
export const cancelAll = () => all.forEach((r) => r.stop(new Cancelled('Cancelled')))

/** A worker that answers one message at a time. It is stopped after a quiet minute, to give its memory back. */
export class Remote {
  private worker: Worker | null = null
  private ready: Promise<void> | null = null
  private waiting = new Map<number, { yes: (v: never) => void; no: (e: Error) => void; progress?: Progress }>()
  private count = 0
  private idle = 0
  private queue: Promise<unknown> = Promise.resolve()
  constructor(
    private make: () => Worker,
    private start: (send: (message: object, transfer?: Transferable[]) => Promise<unknown>, report: Progress) => Promise<unknown>,
  ) {
    all.add(this)
  }

  private send<T>(message: object, transfer: Transferable[] = [], progress?: Progress) {
    return new Promise<T>((yes, no) => {
      const id = ++this.count
      this.waiting.set(id, { yes, no, progress })
      this.worker!.postMessage({ ...message, id }, transfer)
    })
  }

  stop(reason: string | Error = 'The conversion was stopped.') {
    this.worker?.terminate()
    this.worker = this.ready = null
    for (const { no } of this.waiting.values()) no(typeof reason === 'string' ? new Error(reason) : reason)
    this.waiting.clear()
  }

  private launch() {
    const worker = (this.worker = this.make())
    worker.onmessage = ({ data }: MessageEvent<Reply>) => {
      const call = this.waiting.get(data.id)
      if (!call) return
      if (data.progress) return call.progress?.(...data.progress)
      this.waiting.delete(data.id)
      if (data.error !== undefined) call.no(new Error(data.error))
      else call.yes(data.ok as never)
    }
    worker.onerror = (e) => this.worker === worker && this.stop(e.message || 'The converter stopped unexpectedly.')
  }

  /** Starts the engine. One that stays silent for too long is started again from scratch. */
  private async begin(report: Progress) {
    for (let tries = 1; ; tries++) {
      this.launch()
      let timer = 0
      let quiet = false
      const stalled = new Promise<never>((_, no) => {
        this.wind = () => {
          clearTimeout(timer)
          timer = window.setTimeout(() => ((quiet = true), no(new Error('The converter did not start. Close other tabs and try again.'))), 45_000)
        }
      })
      this.wind()
      try {
        await Promise.race([this.start((m, t) => this.send(m, t), (f, l) => (this.wind(), report(f, l))), stalled])
        return
      } catch (e) {
        if (!quiet || tries > 2) throw e
        this.worker?.terminate()
        this.waiting.clear()
      } finally {
        clearTimeout(timer)
      }
    }
  }
  private wind = () => {}

  private open(report: Progress) {
    if (!this.ready) {
      const ready = (this.ready = this.begin(report))
      ready.catch(() => this.ready === ready && this.stop())
    }
    return this.ready
  }

  /** Runs one job. `limit` is how long the engine may stay silent before it is given up on. */
  run<T>(message: object, { transfer, progress, starting, limit = 0 }: { transfer?: Transferable[]; progress?: Progress; starting?: Progress; limit?: number } = {}): Promise<T> {
    const job = async () => {
      clearTimeout(this.idle)
      await this.open(starting ?? (() => {})).catch((e: Error) => {
        throw e instanceof Cancelled ? e : new EngineDown(e.message)
      })
      let watch = 0
      const wind = () => {
        clearTimeout(watch)
        if (limit) watch = window.setTimeout(() => this.stop('The converter stopped responding on this file.'), limit)
      }
      wind()
      try {
        return await this.send<T>(message, transfer, (f, l) => (wind(), progress?.(f, l)))
      } finally {
        clearTimeout(watch)
        this.idle = window.setTimeout(() => this.stop(), 60_000)
      }
    }
    const next = this.queue.then(job, job)
    this.queue = next.catch(() => {})
    return next
  }
}

/** Worker side: answers each message with what `handle` returns. */
export function serve(handle: (message: never, progress: Progress) => Promise<unknown> | unknown) {
  self.onmessage = async ({ data }: MessageEvent<{ id: number }>) => {
    const reply = (r: Omit<Reply, 'id'>, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage({ ...r, id: data.id }, transfer)
    try {
      const ok = await handle(data as never, (f, l) => reply({ progress: [f, l] }))
      const files = Array.isArray(ok) ? ok : [ok]
      reply({ ok }, files.flatMap((f) => (f?.data instanceof Uint8Array && f.data.buffer instanceof ArrayBuffer ? [f.data.buffer] : [])))
    } catch (e) {
      reply({ error: e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e) })
    }
  }
}

export interface Made {
  name: string
  data: Uint8Array<ArrayBuffer>
  /** How long a frame stays, in milliseconds. */
  delay?: number
}
