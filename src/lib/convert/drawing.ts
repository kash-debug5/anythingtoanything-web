import { PDFDocument } from '@cantoo/pdf-lib'
import { openBytes, renderPage } from '../pdfjs'

/** Old Windows drawings land in the middle of an empty page. This cuts the page down to what is drawn. */
export async function cropToInk(pdf: File): Promise<Blob> {
  const bytes = new Uint8Array(await pdf.arrayBuffer())
  const view = await openBytes(bytes.slice())
  const scale = 2
  const canvas = await renderPage(view, 0, scale)
  await view.loadingTask.destroy()
  const { data, width, height } = canvas.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, canvas.width, canvas.height)
  let [x0, y0, x1, y1] = [width, height, 0, 0]
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      if (data[i] < 250 || data[i + 1] < 250 || data[i + 2] < 250) {
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
    }
  if (x1 <= x0 || y1 <= y0) return pdf
  const doc = await PDFDocument.load(bytes)
  const page = doc.getPage(0)
  const pad = 4
  const [x, y, w, h] = [x0 / scale - pad, page.getHeight() - y1 / scale - pad, (x1 - x0) / scale + pad * 2, (y1 - y0) / scale + pad * 2]
  page.setMediaBox(x, y, w, h)
  page.setCropBox(x, y, w, h)
  return new Blob([(await doc.save()) as BlobPart], { type: 'application/pdf' })
}
