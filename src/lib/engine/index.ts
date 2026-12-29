import type { Engine, Job, Progress, Result } from '../../types'

/** Each tool's engine, loaded the first time it runs so the home page stays light. */
const engines: Record<string, () => Promise<Engine>> = {
  'merge-pdf': () => import('./pages').then((m) => m.merge),
  'split-pdf': () => import('./pages').then((m) => m.split),
  'remove-pages': () => import('./pages').then((m) => m.remove),
  'extract-pages': () => import('./pages').then((m) => m.extract),
  'organize-pdf': () => import('./pages').then((m) => m.organize),
  'rotate-pdf': () => import('./pages').then((m) => m.rotate),
  'scan-to-pdf': () => import('./images').then((m) => m.imagesToPdf),
  'jpg-to-pdf': () => import('./images').then((m) => m.imagesToPdf),
  'pdf-to-jpg': () => import('./images').then((m) => m.pdfToImages),
  'compress-pdf': () => import('./optimize').then((m) => m.compress),
  'repair-pdf': () => import('./optimize').then((m) => m.repair),
  'ocr-pdf': () => import('./optimize').then((m) => m.ocr),
  'pdf-to-pdfa': () => import('./optimize').then((m) => m.toPdfA),
  'word-to-pdf': () => import('./officeIn').then((m) => m.toPdf),
  'excel-to-pdf': () => import('./officeIn').then((m) => m.toPdf),
  'powerpoint-to-pdf': () => import('./officeIn').then((m) => m.toPdf),
  'html-to-pdf': () => import('./officeIn').then((m) => m.toPdf),
  'pdf-to-word': () => import('./faithful').then((m) => m.pdfToWord),
  'pdf-to-excel': () => import('./officeOut').then((m) => m.pdfToExcel),
  'pdf-to-powerpoint': () => import('./faithful').then((m) => m.pdfToPowerpoint),
  'pdf-to-markdown': () => import('./words').then((m) => m.pdfToMarkdown),
  'pdf-to-text': () => import('./words').then((m) => m.pdfToText),
  'edit-pdf': () => import('./decorate').then((m) => m.placeMarks('edited')),
  'sign-pdf': () => import('./decorate').then((m) => m.placeMarks('signed')),
  'pdf-forms': () => import('./decorate').then((m) => m.fillForm),
  'page-numbers': () => import('./decorate').then((m) => m.pageNumbers),
  'watermark-pdf': () => import('./decorate').then((m) => m.watermark),
  'crop-pdf': () => import('./decorate').then((m) => m.crop),
  'unlock-pdf': () => import('./security').then((m) => m.unlock),
  'protect-pdf': () => import('./security').then((m) => m.protect),
  'redact-pdf': () => import('./security').then((m) => m.redact),
  'compare-pdf': () => import('./compare').then((m) => m.compareReport),
  'summarize-pdf': () => import('./insights').then((m) => m.summarize),
  'translate-pdf': () => import('./insights').then((m) => m.translate),
}

/** Turns library errors into something a person can act on. */
export function explain(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error)
  if (/out of memory|allocation failed|Array buffer allocation|Invalid array length/i.test(text)) return 'This file needs more memory than the browser can give. Close other tabs, or try it on a computer.'
  if (/encrypted|password/i.test(text) && !/^“|archive/.test(text)) return 'This PDF is locked. Unlock it with its password first, then try again.'
  if (/WinAnsi cannot encode/i.test(text)) return 'This form\'s font cannot show some of the letters you typed. Try them without accents or symbols.'
  if (/Failed to parse|No PDF header|Invalid PDF|Expected instance|Missing PDF/i.test(text)) return 'This PDF is damaged and could not be read. Try the Repair tool first.'
  if (/dynamically imported module|Importing a module|Failed to fetch|expected magic word|Unexpected token '<'/i.test(text)) return 'Part of the app could not load. Check your connection, then try again.'
  return text || 'Something went wrong while processing this file.'
}

export async function runTool(id: string, job: Job, progress: Progress): Promise<Result> {
  const engine = await engines[id]()
  progress(0)
  const result = await engine(job, progress)
  progress(1)
  return result
}

export const blankJob = (): Omit<Job, 'items' | 'options'> => ({ pages: [], marks: [], crop: { x: 0.08, y: 0.08, w: 0.84, h: 0.84 }, cropPage: 0, fields: {} })
