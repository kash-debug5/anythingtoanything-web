/* Words for the Convert pages. Every answer has to match what lib/convert does. */
import { article, formatById, groupOf, likely, nameOf, pairOf, popular, slugOf, type Format } from './formats'
import type { Guide } from './guides'

/** What people ask about a type, answered in one or two sentences. */
const about: Record<string, string> = {
  pdf: 'PDF keeps a page looking the same on every screen and printer. That makes it good for sharing and hard to edit.',
  docx: 'DOCX is the format Word has used since 2007. Google Docs, Pages and LibreOffice open it too.',
  doc: 'DOC is the format Word used until 2007. Many newer apps open it poorly or not at all.',
  odt: 'ODT is the open document format of LibreOffice and OpenOffice.',
  rtf: 'RTF is an old rich text format that nearly every word processor can open.',
  txt: 'A text file holds letters only: no fonts, no pictures, no layout.',
  md: 'Markdown is plain text with simple marks for headings, lists and links. Notes apps, GitHub and AI tools use it.',
  html: 'HTML is the format of web pages.',
  ipynb: 'IPYNB is a Jupyter or Colab notebook: notes, code and results in one file.',
  pptx: 'PPTX is the format PowerPoint has used since 2007. Keynote, Google Slides and LibreOffice open it too.',
  ppt: 'PPT is the format PowerPoint used until 2007.',
  xlsx: 'XLSX is the format Excel has used since 2007. Google Sheets, Numbers and LibreOffice open it too.',
  xls: 'XLS is the format Excel used until 2007. It holds 65,536 rows at most.',
  ods: 'ODS is the open spreadsheet format of LibreOffice and OpenOffice.',
  csv: 'CSV is a table saved as plain text, one line for each row. Almost any program that handles data can read it.',
  json: 'JSON is how most apps and websites pass data to each other.',
  xml: 'XML stores data between named tags. Older business systems and feeds use it a lot.',
  yaml: 'YAML is a tidy text format that many programs use for their settings.',
  jpg: 'JPG is the most common photo format. Every phone, computer and website opens it.',
  png: 'PNG stores every pixel exactly and can be see-through. It suits screenshots, logos and drawings.',
  webp: 'WebP is a format from Google that makes pictures on websites load faster. Some older programs cannot open it.',
  heic: 'HEIC is how iPhones and iPads save photos since iOS 11. It takes about half the space of a JPG, but many Windows programs and websites cannot open it.',
  avif: 'AVIF is a new web format with very small files. Many desktop programs cannot open it yet.',
  tiff: 'TIFF keeps every pixel and can hold many pages. Scanners, printers and archives use it.',
  svg: 'SVG describes shapes instead of pixels, so it stays sharp at any size.',
  gif: 'GIF is an old format for short moving pictures. It holds 256 colours and no sound, and the files are large.',
  ico: 'ICO holds one icon in several sizes. Windows programs and website favicons use it.',
  psd: 'PSD is the working file of Photoshop, with its layers.',
  raw: 'A RAW file is what the camera\'s sensor saw, before it was made into a picture. Each maker has its own type: CR2 and CR3 from Canon, NEF from Nikon, ARW from Sony, DNG from Adobe and many phones.',
  epub: 'EPUB is the standard e-book format. Apple Books, Kobo and most reading apps open it, and Send to Kindle accepts it.',
  mobi: 'MOBI is an older Kindle format. Amazon no longer accepts it for new books.',
  azw3: 'AZW3 is a Kindle format, also called KF8.',
  cbz: 'CBZ is a comic book: a ZIP with one picture for each page.',
  mp4: 'MP4 plays on almost every phone, computer, TV and website.',
  mov: 'MOV is the format of iPhone videos and QuickTime.',
  mkv: 'MKV can hold a film with several languages and subtitles. TVs, phones and editing programs often refuse it.',
  webm: 'WebM is a video format made for websites. Screen recorders often save it.',
  avi: 'AVI is a Windows video format from the 1990s.',
  wmv: 'WMV is a Windows video format. Macs and phones do not play it by themselves.',
  mp3: 'MP3 plays on everything that makes sound.',
  wav: 'WAV holds sound without any compression. Editing programs like it, and the files are large.',
  m4a: 'M4A is what iPhones use for voice memos and what iTunes sells.',
  m4r: 'M4R is the format of iPhone ringtones. They can be 40 seconds long at most.',
  flac: 'FLAC keeps every detail of a recording in about half the space of a WAV.',
  ogg: 'OGG is an open sound format that games and some apps use.',
  opus: 'Opus makes very small files for speech. WhatsApp voice notes use it.',
  aac: 'AAC is plain compressed sound, taken out of a video or a broadcast.',
  wma: 'WMA is a Windows sound format. Macs and phones do not play it by themselves.',
  eml: 'EML is one email saved as a file, by Apple Mail, Thunderbird, Gmail and others.',
  msg: 'MSG is one email saved by Outlook. It normally needs Outlook to open.',
  vcf: 'VCF holds contact cards. Phones and address books export it.',
  srt: 'SRT is the most common subtitle format. Nearly every player reads it.',
  vtt: 'VTT is the subtitle format of web pages.',
  rar: 'RAR is the format of WinRAR. Windows, Macs and phones often cannot open it by themselves.',
  '7z': '7Z is the format of 7-Zip. It packs tightly, but many devices need an extra app to open it.',
  zip: 'ZIP opens on every computer and phone without an extra app.',
  ttf: 'TTF is a font that you install on a computer.',
  woff2: 'WOFF2 is a font packed for websites. It is much smaller than a TTF.',
  gpx: 'GPX holds routes and tracks from GPS watches, bike computers and hiking apps.',
  kml: 'KML holds places and routes for Google Earth and Google Maps.',
}

const lossy = /^(jpg|webp|heic|avif)$/
const exact = /^(png|tiff|bmp)$/
const plainSound = /^(wav|flac|aiff)$/

/** What happens to the quality. Said the way it is, also where something gets lost. */
export function qualityOf(from: string, to: string): string {
  const [a, b] = [formatById.get(from)!, formatById.get(to)!]
  const one = (f: Format) => `${article(f.name)} ${f.name}`
  if (a.group === 'archive') return 'Nothing changes. The files inside come out exactly as they went in, folders included.'
  if (to === 'zip') return 'Nothing changes. The file is only packed, and comes out exactly as it went in.'
  if (from === 'cbz') return to === 'pdf' ? 'The pictures go into the PDF as they are, one on each page, without being compressed again.' : 'The pictures come out exactly as they are, in reading order.'
  if (a.group === 'image') return pictureQuality(a, b)
  if (a.group === 'video') return filmQuality(a, b)
  if (a.group === 'audio') {
    if (b.group === 'video') return 'The sound plays over its cover, or over a plain card with its name. Sound that already fits is copied as it is.'
    if (plainSound.test(to)) return plainSound.test(from) ? 'Nothing is lost.' : `Nothing more is lost, but ${one(b)} cannot bring back what the ${a.name} already dropped.`
    if (to === 'm4r') return 'The sound is saved at high quality. Set the second to start at, and the first 40 seconds from there are used.'
    if (/^(m4a|m4r|aac|caf)$/.test(from) && /^(m4a|aac)$/.test(to)) return 'Usually nothing is lost: AAC sound is copied as it is, only the packing changes.'
    return plainSound.test(from) ? 'On Best, most people cannot tell the result from the original.' : 'The sound is encoded a second time. Best uses a very high rate to keep the difference too small to hear.'
  }
  if (a.group === 'subtitles') return /^(txt|docx|pdf)$/.test(to) ? 'Only the words are kept, without the times.' : 'The words and times stay the same. Colours and positions are dropped where the new type has no place for them.'
  if (a.group === 'font') return 'The letters are identical. Only the packing changes.'
  if (from === 'vcf') return 'Every card becomes a row, with a column for each kind of detail: names, phone numbers, emails, addresses and notes. Photos are left out.'
  if (from === 'ics') return 'Every event becomes a row, with its title, times, place and notes.'
  if (to === 'vcf') return 'Every row becomes a contact card. Columns named after names, phones, emails and addresses are recognised.'
  if (/^(gpx|kml|geojson)$/.test(from)) return 'Tracks, routes, points, names and heights are kept. Heart rate and similar extras are left out.'
  if (a.group === 'data') return b.group === 'sheet' ? 'Each record becomes a row and each field a column. Lists inside a record are joined into one cell.' : b.group === 'data' ? 'Every value is kept. Comments are left out.' : 'Each record becomes a row of a table that is easy to read.'
  if (a.group === 'sheet') return sheetQuality(from, to, b)
  if (a.group === 'mail') return 'The sender, date, subject, text and pictures are kept, and attachments are listed by name.'
  if (from === 'ipynb') return to === 'py' ? 'The code is kept, and notes become comments. Results are left out.' : 'Notes, code, tables and charts are kept, in the order they have in the notebook.'
  if (from === 'pdf') return fromPdfQuality(to, b)
  if (a.group === 'ebook') return to === 'pdf' ? 'Chapters, pictures and text styles are kept, and the text is laid out on A4 pages.' : to === 'txt' ? 'Only the words are kept, chapter by chapter. Books with copy protection cannot be converted.' : 'Chapters, pictures and text styles are kept. Books with copy protection cannot be converted.'
  if (to === 'svg') return 'Each page becomes one drawing that stays sharp at any size.'
  if (b.group === 'image') return 'Each page becomes a sharp picture. 300 dots per inch is print quality, and 600 is there if you need more.'
  if (a.group === 'slides' && to === 'txt') return 'Only the words are kept, slide by slide.'
  if (a.group === 'slides' && to === 'docx') return 'Each slide becomes a page that looks the same, with its words in text boxes.'
  if (a.group === 'slides' && (to === 'md' || to === 'html')) return `Headings, lists${to === 'html' ? ', pictures' : ''} and words are kept, slide by slide. The look of the slides is not.`
  if (to === 'txt') return 'Only the words are kept. Tables become lines with gaps between the cells.'
  if (to === 'md') return 'Headings, lists, links, tables and emphasis are kept. Pictures are saved as files next to the text.'
  if (to === 'epub') return 'Headings become chapters, and pictures, lists, tables and emphasis are kept. The reader\'s app decides on the font and the size.'
  if (to === 'pptx' && a.group === 'document') return 'Each page becomes a slide, with its words in text boxes where they were and its pictures in place.'
  if (from === 'txt' || from === 'py') return 'Every word and line break is kept, in a clean font that is easy to read.'
  if (from === 'md') return 'Headings, lists, tables, code blocks and links all come out formatted.'
  if (from === 'html') return 'Text, headings, tables, colours, boxes and pictures stored in the file are kept. Pictures that the page loads from the internet are left out.'
  if (to === 'html') return 'Text, styles, pictures and tables are kept in one file that opens in any browser. A web page has no fixed pages.'
  return `Text, fonts, styles, pictures, tables and ${a.group === 'slides' ? 'slide' : 'page'} layout are carried over. Small shifts are possible where a font is not free to use: a lookalike with the same widths takes its place.`
}

function pictureQuality(a: Format, b: Format): string {
  const [from, to] = [a.id, b.id]
  const loses = lossy.test(from)
  if (to === 'txt') return 'The words in the picture are read out. This works best for sharp, printed English text.'
  if (to === 'docx' || to === 'pptx') return `The picture is placed on ${to === 'docx' ? 'a page' : 'a slide'} at full quality. To get words that you can edit, convert it to text.`
  if (from === 'emf') return to === 'pdf' ? 'The shapes stay shapes, so the PDF is sharp at any size.' : 'The drawing becomes a sharp picture at a large size.'
  if (from === 'svg') return to === 'pdf' ? 'The shapes stay shapes, so the PDF is sharp at any size.' : `You choose how many pixels wide the picture gets, and it is drawn sharply at that size.${/^(jpg|bmp|ppm|pcx|hdr)$/.test(to) ? '' : ' See-through parts stay see-through.'}`
  if (to === 'svg') return 'The picture is traced into shapes. That works well for logos, icons and simple drawings. Photos come out looking painted.'
  if (to === 'ico') return 'The icon holds every usual size from 16 to 256 pixels, each made from your original. Start with a square picture of 256 pixels or more.'
  if (b.group === 'video') return 'Every frame is kept with its own timing, and the video is usually much smaller. See-through parts become white.'
  if (from === 'raw') return 'The full resolution is kept, with the white balance that the camera chose. For control over light and colour, use a photo editor instead.'
  if (to === 'pdf') return loses && from !== 'jpg' ? 'The picture keeps its full size, and the change cannot be seen by eye. Each photo gets a page of its own.' : 'The picture keeps every pixel. Files with several pages keep all of them.'
  if (to === 'gif') return from === 'apng' || from === 'webp' ? 'Movement is kept. GIF holds 256 colours at most, so some shades are lost.' : 'GIF holds 256 colours at most, so photos lose some shades. PNG keeps them all.'
  if (from === 'gif' || from === 'apng') return /^(webp|apng)$/.test(to) ? 'Every frame and every colour is kept, and the picture still moves.' : `The first frame is saved, or every frame if you like. ${b.name} does not move.`
  if (exact.test(to)) return loses ? `${b.name} stores every pixel of the ${a.name} exactly. The file gets larger, and detail that the ${a.name} already dropped does not come back.` : 'Nothing is lost. Every pixel is stored exactly.'
  if (/^(webp|jxl)$/.test(to) && !loses) return `On Best, nothing is lost: every pixel stays the same. Good and Small make smaller files with tiny changes.`
  if (/^(exr|hdr)$/.test(from) && !/^(exr|hdr)$/.test(to)) return `${a.name} holds more light than a screen can show. The very bright parts are cut off, as most viewers do.`
  return `The size in pixels stays the same. ${to === 'jpg' || to === 'avif' || to === 'jp2' || to === 'webp' || to === 'jxl' ? 'On Best, the change cannot be seen by eye.' : `${article(b.name) === 'an' ? 'An' : 'A'} ${b.name} keeps the picture as it is.`}${to === 'jpg' && /^(png|psd|tiff|ico|icns|xcf)$/.test(from) ? ' JPG cannot be see-through, so clear parts get a colour that you choose.' : ''}`
}

/** Containers that hold the same few kinds of video, so that a move between them needs no new encoding. */
const roomy = /^(mp4|mov|mkv|m4v|ts|flv|3gp)$/
function filmQuality(a: Format, b: Format): string {
  const [from, to] = [a.id, b.id]
  if (b.group === 'audio') {
    if (to === 'm4r') return 'The sound is saved at high quality. Set the second to start at, and the first 40 seconds from there are used.'
    if (/^(m4a|aac)$/.test(to) && roomy.test(from)) return 'Often nothing is lost: most videos hold AAC sound, which is copied as it is.'
    return plainSound.test(to) ? 'The sound is unpacked and nothing more is lost.' : `The sound is saved at a high rate${to === 'mp3' ? ' of 320 kbps' : ''} on Best, so the difference is too small to hear.`
  }
  if (to === 'gif') return 'GIF holds only 256 colours, so some shades are lost. ATA picks the best 256 for your clip. A shorter clip or a smaller width keeps the file small.'
  if (to === 'webp') return 'A moving picture in full colour, much smaller than a GIF. A shorter clip or a smaller width keeps the file small. There is no sound.'
  if (b.group === 'image') return `You get one ${b.name} for every second, or as often as you like, at the full size of the video.`
  if ((roomy.test(from) && roomy.test(to)) || (from === 'webm' && to === 'mkv') || (/^(mpg|ts)$/.test(from) && /^(mkv|ts|mpg)$/.test(to))) return `Often nothing is lost at all: if the video inside already fits in ${b.name}, it is copied as it is. If it has to be encoded again, Best keeps it very close to the original.`
  return `The video is encoded again for ${b.name}. Best keeps it very close to the original, at full size.`
}

function sheetQuality(from: string, to: string, b: Format): string {
  const plain = /^(csv|tsv|dbf)$/.test(from)
  if (b.group === 'data') return 'The first row gives the names of the fields, and every other row becomes a record. Numbers and dates stay numbers and dates.'
  if (to === 'pdf') return plain ? 'Every row and column is laid out in a clean table with a heading row.' : 'Every sheet is laid out on pages with its colours, borders and charts, and all columns side by side where they fit.'
  if (/^(html|md)$/.test(to)) return `Every sheet becomes a table.${plain ? '' : ' Formulas are saved as their results, and charts are left out.'}`
  if (/^(csv|tsv)$/.test(to)) return plain ? 'Every cell is kept.' : `The values are kept, as they were last worked out. ${b.name} has no place for formulas, colours or charts. A workbook with several sheets gives one ${b.name} for each.`
  if (plain) return 'Every cell is kept. Numbers become real numbers, and long codes or numbers with leading zeros stay as text, so nothing gets rounded.'
  return 'Values, formulas, colours, column widths and charts are carried over. Macros are left out.'
}

function fromPdfQuality(to: string, b: Format): string {
  if (to === 'epub') return 'The words, headings, pictures and simple tables are kept, and they flow to fit the reader\'s screen. The fixed page layout is given up, because an e-book has none.'
  if (to === 'svg') return 'Each page becomes one drawing that stays sharp at any size.'
  if (b.group === 'image') return 'Each page becomes a sharp picture. 300 dots per inch is print quality, and 600 is there if you need more.'
  if (b.group === 'sheet') return 'Tables become rows and columns, with real numbers. Each page gets a sheet of its own. Tables with merged cells may need tidying.'
  if (b.group === 'slides') return 'Each page becomes a slide, with its words in text boxes where they were and its pictures in place.'
  if (to === 'txt') return 'Only the words are kept, in reading order. Scanned pages need OCR first.'
  if (to === 'md' || to === 'html') return 'Headings, paragraphs, lists and simple tables are rebuilt. The fixed page layout is given up.'
  return 'Fonts, sizes, colours, pictures, lines and tables are rebuilt to match the page. Complex pages use text boxes, so that everything stays where it was.'
}

const a = article
/** "a JPG", "an MP4", with the bare ending where a product name would read oddly. */
export const fileWord = (f: Format) => (/^(docx|xlsx|pptx)$/.test(f.id) ? `${f.name} file` : f.id === 'txt' ? 'text file' : f.id === 'raw' ? 'RAW photo' : f.id === 'ipynb' ? 'notebook' : f.id === 'md' ? 'Markdown file' : f.name)

export interface PairPage extends Guide {
  name: string
  blurb: string
  related: string[]
}

const download: Record<string, string> = { office: 'about 78 MB', film: 'about 12 MB', image: 'about 6 MB' }

export function pairPage(from: string, to: string): PairPage {
  const [x, y] = [formatById.get(from)!, formatById.get(to)!]
  const [one, two] = [fileWord(x), fileWord(y)]
  const options = x.group === 'image' && y.group === 'image' && to !== 'svg' ? (from === 'svg' ? 'Choose how large the picture should be.' : 'Keep the best quality, or pick a smaller size.')
    : to === 'svg' ? 'Choose how many colours to trace.'
    : x.group === 'image' && to === 'pdf' && from !== 'svg' ? 'Choose the page size, and whether all pictures go into one PDF.'
    : y.group === 'image' && x.group !== 'video' ? 'Choose how sharp the pictures should be. 300 suits print.'
    : to === 'gif' ? 'Choose the width and which seconds to use.'
    : y.group === 'video' || y.group === 'audio' ? 'Keep the best quality, or cut out just the part you need.'
    : 'Add more files if you like. They are converted in one go.'
  const start = one === x.name && !/ /.test(one) ? `${one} file` : one
  return {
    name: `${x.name} to ${y.name}`,
    blurb: `Turn ${a(start)} ${start} into ${a(two)} ${two}. ${x.group === 'image' && y.group === 'image' && to !== 'svg' ? 'Full size, best quality, as many as you like.' : 'Free, and without sending it anywhere.'}`,
    title: `How to convert ${x.name} to ${y.name}`,
    steps: [`Choose one or more ${start.replace(/y$/, 'ie')}s, or drop them on this page.`, options, `Select Convert and download the ${two}. Several files come together as a ZIP.`],
    questions: [
      ['What happens to the quality?', qualityOf(from, to)],
      ...(about[from] ? [[`What is ${a(start)} ${start}?`, about[from]] as [string, string]] : []),
      ...(about[to] && to !== 'pdf' ? [[`Why ${two}?`, about[to]] as [string, string]] : []),
      ...need(from, to),
    ],
    related: relatedTo(from, to),
  }
}

function need(from: string, to: string): [string, string][] {
  const [a, b] = [formatById.get(from)!.group, formatById.get(to)!.group]
  const kind = a === 'video' || a === 'audio' || b === 'video' ? 'film' : a === 'image' && b === 'image' ? 'image' : /^(docx|doc|odt|rtf|ppt|pptx|xls|ods|txt|md|html|ipynb|epub|mobi|eml|msg|svg)$/.test(from) && !/^(txt|md|html|epub|csv|json)$/.test(to) ? 'office' : null
  return kind ? [['Does it need a download?', `Nothing to install. The first conversion of this kind fetches ${download[kind]} into your browser, which keeps it. After that it starts quickly and works without a connection.`]] : []
}

function relatedTo(from: string, to: string) {
  const score = ([f, t]: [string, string]) => (f === to && t === from ? 5 : 0) + (f === from ? 3 : 0) + (t === to ? 2 : 0) + (formatById.get(f)!.group === formatById.get(from)!.group ? 1 : 0)
  return popular
    .filter(([f, t]) => f !== from || t !== to)
    .map((p) => [p, score(p)] as const)
    .sort((p, q) => q[1] - p[1])
    .slice(0, 8)
    .map(([p]) => slugOf(...p))
}

/** The conversions people look for most. */
export const topPairs = ['heic-to-jpg', 'webp-to-png', 'png-to-jpg', 'mp4-to-mp3', 'mov-to-mp4', 'mp4-to-gif', 'm4a-to-mp3', 'epub-to-pdf', 'excel-to-csv', 'json-to-csv', 'doc-to-word', 'rar-to-zip']

export const pairName = (slug: string) => {
  const [from, to] = pairOf.get(slug)!
  return `${nameOf(from)} to ${nameOf(to)}`
}

/** The first line under a format's name in the list of all types. */
export const aboutFormat = (id: string) => about[id] ?? `${formatById.get(id)!.what}.`

export const convertGuide: Guide = {
  title: 'How to convert a file',
  steps: ['Choose files of any kind, or drop them on this page. You can mix types.', 'Pick what they should become. ATA shows only the types that will work.', 'Select Convert and download. Several files come together as a ZIP.'],
  questions: [
    ['Will the quality drop?', 'Not if it can be avoided. Best is the normal setting: pictures keep their full size, and video and sound are copied without a second round of compression where the new type allows it. Where something must be lost, the result says so.'],
    ['Why is a type I want not in the list?', 'The list holds only what gives a file you can use. A song cannot become a spreadsheet, so ATA does not offer it.'],
    ['Why does the first conversion take longer?', 'ATA fetches the part it needs once and your browser keeps it: about 6 MB for pictures, 12 MB for video and sound, and 78 MB for Office files. Later conversions start quickly and work offline.'],
    ['Is there a size limit?', 'ATA sets none. Your device\'s memory is the real limit, so very long videos are better done on a computer than on a phone.'],
    ['Which files can ATA not read?', 'Pages, Numbers, Keynote, Visio, Publisher, InDesign, CorelDRAW, CAD drawings, EPS and DjVu. Drop one anyway and ATA tells you how to save it as something that works.'],
  ],
}

export const groupName = (f: Format) => groupOf.get(f.group)!.name
export { likely }
