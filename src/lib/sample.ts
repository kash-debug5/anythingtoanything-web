import { PDFDocument, rgb } from '@cantoo/pdf-lib'
import type { FileKind } from '../types'
import { htmlToBlocks, setBlocks } from './engine/layout'

/* Practice files, made on the spot. The seed library is invented. */

function photo(w = 1400, h = 900) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const x = c.getContext('2d')!
  const sky = x.createLinearGradient(0, 0, 0, h)
  sky.addColorStop(0, '#7fbdf5')
  sky.addColorStop(1, '#f7e2c4')
  x.fillStyle = sky
  x.fillRect(0, 0, w, h)
  x.fillStyle = '#ffd94f'
  x.beginPath()
  x.arc(w * 0.76, h * 0.26, h * 0.1, 0, 7)
  x.fill()
  ;['#7dbb86', '#549f6c', '#2f7d55'].forEach((color, i) => {
    x.fillStyle = color
    x.beginPath()
    x.moveTo(0, h)
    for (let p = 0; p <= w; p += 20) x.lineTo(p, h * (0.56 + i * 0.13) + Math.sin(p / (190 - i * 34) + i * 2) * h * 0.055)
    x.lineTo(w, h)
    x.fill()
  })
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 260; i++) {
    x.fillStyle = ['#ff7f9d', '#ffdb57', '#ffffff', '#c9a7ff'][i % 4]
    x.beginPath()
    x.arc(rnd() * w, h * (0.84 + rnd() * 0.16), 5 + rnd() * 9, 0, 7)
    x.fill()
  }
  // Grain, so the photo compresses the way a real one does.
  const img = x.getImageData(0, 0, w, h)
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (rnd() - 0.5) * 26
    img.data[i] += n
    img.data[i + 1] += n
    img.data[i + 2] += n
  }
  x.putImageData(img, 0, 0)
  return c
}

const report = (second: boolean) => `
<h1>Riverside Seed Library</h1>
<p><i>Spring report${second ? ', revised' : ''}</i></p>
<img src="${photo().toDataURL('image/jpeg', 0.97)}">
<p>The seed library lends vegetable and flower seeds to anyone with a library card. Borrowers grow the plants, save seed at the end of the season and bring some back. This report covers the first ${second ? 'five' : 'four'} months of the year.</p>
<h2>What people borrowed</h2>
<p>Tomatoes were the most borrowed seed for the third spring in a row. Beans came second because they are easy to save, and new growers were pointed to them at the front desk. Borrowing rose fastest among families who came to the Saturday workshops.</p>
<table><tr><th>Seed</th><th>Packets lent</th><th>Packets returned</th></tr>
<tr><td>Tomato</td><td>${second ? 231 : 214}</td><td>86</td></tr><tr><td>Climbing bean</td><td>167</td><td>102</td></tr><tr><td>Lettuce</td><td>142</td><td>${second ? 37 : 31}</td></tr><tr><td>Sunflower</td><td>98</td><td>64</td></tr></table>
<h2>Why returns matter</h2>
<p>Seed that is returned has already survived a summer in this town. Each year of saving makes the plants better suited to the clay soil and the late frosts here. Returns also keep the library free, since every packet that comes back is one that does not need to be bought.</p>
<p>${second ? 'Lettuce returns are still low, although a step-by-step card has started to help.' : 'Lettuce returns are low.'} Most borrowers eat the plant before it flowers, so there is no seed left to save. The volunteers will ask growers to leave two plants standing in each bed.</p>
<h2>Plans for summer</h2>
<ul><li>Run a seed cleaning evening in August</li><li>Label every drawer with the last year it was grown</li><li>${second ? 'Open the greenhouse on Wednesday mornings' : 'Find a second home for the greenhouse benches'}</li></ul>
<h2>How to join</h2>
<p>Bring a library card to the front desk and choose up to six packets. A volunteer will write down what was taken and give advice on when to sow. There is no fee, and nobody is turned away if a crop fails.</p>
`

async function reportPdf(second = false) {
  const doc = await PDFDocument.create()
  await setBlocks(doc, htmlToBlocks(report(second)), [420, 595], 40)
  doc.setTitle('Riverside Seed Library')
  return doc
}

async function formPdf() {
  const doc = await PDFDocument.create()
  await setBlocks(doc, htmlToBlocks('<h1>Seed library sign-up</h1><p>Fill in every line. A volunteer will bring your card to the desk.</p>'), [420, 595], 40)
  const page = doc.getPage(0)
  const form = doc.getForm()
  const line = (label: string, y: number) => page.drawText(label, { x: 40, y: y + 5, size: 10, color: rgb(0.08, 0.09, 0.23) })
  for (const [i, name] of ['Name', 'Street', 'Phone'].entries()) {
    line(name, 410 - i * 40)
    form.createTextField(name).addToPage(page, { x: 130, y: 406 - i * 40, width: 240, height: 22, borderWidth: 0.7 })
  }
  line('Borrowing', 290)
  const kind = form.createDropdown('Borrowing')
  kind.addOptions(['Vegetables', 'Flowers', 'Both'])
  kind.addToPage(page, { x: 130, y: 286, width: 160, height: 22, borderWidth: 0.7 })
  line('Grown before', 250)
  const before = form.createRadioGroup('Grown before')
  before.addOptionToPage('Yes', page, { x: 130, y: 250, width: 14, height: 14 })
  before.addOptionToPage('No', page, { x: 190, y: 250, width: 14, height: 14 })
  page.drawText('Yes', { x: 150, y: 253, size: 10 })
  page.drawText('No', { x: 210, y: 253, size: 10 })
  form.createCheckBox('Newsletter').addToPage(page, { x: 130, y: 212, width: 14, height: 14 })
  page.drawText('Send me the monthly newsletter', { x: 152, y: 215, size: 10 })
  return doc
}

/** A photo-like picture of a typed page: grey, slightly shaded, no real text inside. */
async function scanImage() {
  const { openBytes, renderPage } = await import('./pdfjs')
  const doc = await PDFDocument.create()
  await setBlocks(doc, htmlToBlocks('<h1>Notice to growers</h1><p>The greenhouse will be closed on Friday while the heater is repaired. Please water your trays on Thursday evening. Seedlings left on the top shelf will be moved to the reading room.</p><h2>What to bring</h2><ul><li>A tray with your name on it</li><li>Two labels and a pencil</li></ul>'), [420, 420], 40)
  const open = await openBytes(await doc.save())
  const page = await renderPage(open, 0, 3)
  await open.loadingTask.destroy()
  const ctx = page.getContext('2d')!
  const shade = ctx.createLinearGradient(0, 0, page.width, page.height)
  shade.addColorStop(0, '#fbf6ea')
  shade.addColorStop(1, '#b3aa9a')
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.globalCompositeOperation = 'multiply'
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, page.width, page.height)
  return page
}

const blobOf = (c: HTMLCanvasElement) => new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/jpeg', 0.94))

export async function sampleFiles(toolId: string, kind: FileKind): Promise<File[]> {
  const pdf = async (doc: PDFDocument, name: string) => new File([(await doc.save()) as BlobPart], name, { type: 'application/pdf' })
  if (kind === 'image') {
    if (toolId === 'scan-to-pdf') return [new File([await blobOf(await scanImage())], 'Notice photo.jpg', { type: 'image/jpeg' })]
    return [new File([await blobOf(photo())], 'Meadow.jpg', { type: 'image/jpeg' }), new File([await blobOf(photo(900, 1200))], 'Meadow tall.jpg', { type: 'image/jpeg' })]
  }
  if (kind === 'html') return [new File([`<!doctype html><title>Seed library</title>${report(false)}`], 'Seed library.html', { type: 'text/html' })]
  if (kind === 'word') {
    const { Document, HeadingLevel, Packer, Paragraph, Table, TableCell, TableRow, TextRun } = await import('docx')
    const cell = (t: string) => new TableCell({ children: [new Paragraph(t)] })
    const doc = new Document({
      sections: [
        {
          children: [
            new Paragraph({ text: 'How to save bean seed', heading: HeadingLevel.HEADING_1 }),
            new Paragraph({ children: [new TextRun('Leave the pods on the plant until they are '), new TextRun({ text: 'dry and brittle', bold: true }), new TextRun('. Then shell them indoors and spread the beans on a tray for a week.')] }),
            new Paragraph({ text: 'What you need', heading: HeadingLevel.HEADING_2 }),
            new Paragraph({ text: 'A paper envelope', bullet: { level: 0 } }),
            new Paragraph({ text: 'A pencil for the label', bullet: { level: 0 } }),
            new Paragraph({ text: 'When to pick', heading: HeadingLevel.HEADING_2 }),
            new Table({ rows: [['Bean', 'Ready in'], ['Climbing', 'September'], ['Dwarf', 'August']].map((r) => new TableRow({ children: r.map(cell) })) }),
          ],
        },
      ],
    })
    return [new File([await Packer.toBlob(doc)], 'Saving bean seed.docx')]
  }
  if (kind === 'excel') {
    const { default: write } = await import('write-excel-file/browser')
    const rows = [['Seed', 'January', 'February', 'March', 'April'], ['Tomato', 31, 58, 74, 51], ['Climbing bean', 22, 40, 61, 44], ['Lettuce', 18, 39, 52, 33], ['Sunflower', 9, 21, 37, 31]]
    return [new File([await write(rows.map((r) => r.map((value) => ({ value })))).toBlob()], 'Packets lent.xlsx')]
  }
  if (kind === 'powerpoint') {
    const { default: Pptx } = await import('pptxgenjs')
    const deck = new Pptx()
    const one = deck.addSlide()
    one.addText('Seed library in four months', { x: 0.6, y: 0.5, w: 8.6, h: 1, fontSize: 36, bold: true })
    one.addImage({ data: photo(1000, 560).toDataURL('image/jpeg', 0.85), x: 0.6, y: 1.7, w: 5.6, h: 3.1 })
    const two = deck.addSlide()
    two.addText('What comes next', { x: 0.6, y: 0.5, w: 8.6, h: 1, fontSize: 36, bold: true })
    two.addText('Seed cleaning evening in August', { x: 0.6, y: 1.8, w: 8, h: 0.6, fontSize: 22 })
    two.addText('A label on every drawer', { x: 0.6, y: 2.5, w: 8, h: 0.6, fontSize: 22 })
    return [new File([(await deck.write({ outputType: 'blob' })) as Blob], 'Seed library.pptx')]
  }
  if (toolId === 'pdf-forms') return [await pdf(await formPdf(), 'Sign-up form.pdf')]
  if (toolId === 'ocr-pdf') {
    const doc = await PDFDocument.create()
    const image = await doc.embedJpg(await (await blobOf(await scanImage())).arrayBuffer())
    doc.addPage([420, 420]).drawImage(image, { width: 420, height: 420 })
    return [await pdf(doc, 'Scanned notice.pdf')]
  }
  if (toolId === 'unlock-pdf') {
    const doc = await reportPdf()
    doc.encrypt({ userPassword: 'seeds', ownerPassword: 'seeds' })
    return [await pdf(doc, 'Locked (password is seeds).pdf')]
  }
  if (toolId === 'compare-pdf' || toolId === 'merge-pdf') return [await pdf(await reportPdf(), 'Spring report.pdf'), await pdf(await reportPdf(true), 'Spring report revised.pdf')]
  return [await pdf(await reportPdf(), 'Spring report.pdf')]
}

/** A practice photo for the Convert screen. */
export const samplePhoto = () => new Promise<File>((yes) => photo().toBlob((b) => yes(new File([b!], 'spring meadow.png', { type: 'image/png' })), 'image/png'))
