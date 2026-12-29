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
  const pair = `${from}>${to}`
  if (to === 'zip' || a.group === 'archive') return 'Nothing changes. The files inside come out exactly as they went in, folders included.'
  if (pair === 'png>svg') return 'The picture is traced into shapes. That works well for logos, icons and simple drawings. Photos come out looking painted.'
  if (to === 'ico') return 'The icon holds every usual size from 16 to 256 pixels, each made from your original. Start with a square picture of 256 pixels or more.'
  if (pair === 'svg>png') return 'You choose how many pixels wide the picture gets, and it is drawn sharply at that size. See-through parts stay see-through.'
  if (pair === 'svg>pdf') return 'The shapes stay shapes, so the PDF is sharp at any size.'
  if (pair === 'gif>mp4') return 'Every frame is kept with its own timing, and the video is usually much smaller than the GIF.'
  if (pair === 'mp4>gif') return 'GIF holds only 256 colours, so some shades are lost. ATA picks the best 256 for your clip. A shorter clip or a smaller width keeps the file small.'
  if (from === 'raw') return 'The full resolution is kept, with the white balance that the camera chose. For control over light and colour, use a photo editor instead.'
  if (a.group === 'image' && to === 'pdf') return lossy.test(from) && from !== 'jpg' ? 'The picture keeps its full size, and the change cannot be seen by eye. Each photo gets a page of its own.' : 'The picture keeps every pixel. Files with several pages keep all of them.'
  if (a.group === 'image' && b.group === 'image') {
    if (exact.test(to)) return lossy.test(from) ? `${b.name} stores every pixel of the ${a.name} exactly. The file gets larger, and detail that the ${a.name} already dropped does not come back.` : 'Nothing is lost. Every pixel is stored exactly.'
    if (to === 'webp' && !lossy.test(from)) return 'On Best, nothing is lost: every pixel stays the same. Good and Small make smaller files with tiny changes.'
    return `The size in pixels stays the same. On Best, the change cannot be seen by eye.${from === 'png' && to === 'jpg' ? ' JPG cannot be see-through, so clear parts get a colour that you choose.' : ''}`
  }
  if (a.group === 'video' && b.group === 'audio') return plainSound.test(to) ? 'The sound is unpacked and nothing more is lost.' : `The sound is saved as a ${b.name} of high quality, up to 320 kbps on Best.`
  if (a.group === 'video') return /^(mov|mkv|m4v|flv|ts|3gp)$/.test(from) ? `Often nothing is lost at all: if the video inside already fits in ${b.name}, it is copied as it is. If it has to be encoded again, Best keeps it very close to the original.` : `The video has to be encoded again. Best keeps it very close to the original at full size.`
  if (a.group === 'audio') {
    if (plainSound.test(to)) return plainSound.test(from) ? 'Nothing is lost.' : `Nothing more is lost, but a ${b.name} cannot bring back what the ${a.name} already dropped.`
    if (to === 'm4r') return 'The sound is encoded once at high quality. Set the second to start at, and the first 40 seconds from there are used.'
    return plainSound.test(from) ? 'Best uses 320 kbps, which most people cannot tell from the original.' : 'The sound is encoded a second time. Best uses 320 kbps to keep the difference too small to hear.'
  }
  if (a.group === 'subtitles') return 'The words and times stay the same. Colours and positions are dropped where the new type has no place for them.'
  if (a.group === 'font') return 'The letters are identical. Only the packing changes.'
  if (a.group === 'contacts') return 'Every card becomes a row, with a column for each kind of detail: names, phone numbers, emails, addresses and notes. Photos are left out.'
  if (from === 'gpx') return 'Tracks, routes, points, names and heights are kept. Heart rate and similar extras are left out.'
  if (a.group === 'data' || (a.group === 'sheet' && b.group === 'data')) return b.group === 'sheet' ? 'Each record becomes a row and each field a column. Lists inside a record are joined into one cell.' : a.group === 'sheet' ? 'The first row gives the names of the fields, and every other row becomes a record. Numbers and dates stay numbers and dates.' : 'Every value is kept. Comments are dropped, because JSON has no place for them.'
  if (pair === 'xlsx>csv') return 'The values are kept, as Excel last worked them out. CSV has no place for formulas, colours or charts. A workbook with several sheets gives one CSV for each.'
  if (pair === 'csv>xlsx') return 'Every cell is kept. Numbers become real numbers, and long codes or numbers with leading zeros stay as text, so nothing gets rounded.'
  if (a.group === 'sheet') return 'Values, formulas, colours, column widths and charts are carried over. Macros are left out.'
  if (a.group === 'mail') return 'The sender, date, subject, text and pictures are kept, and attachments are listed by name.'
  if (from === 'ipynb') return 'Notes, code, tables and charts are kept, in the order they have in the notebook.'
  if (from === 'cbz') return 'The pictures go into the PDF as they are, one on each page, without being compressed again.'
  if (from === 'pdf') return 'The words, headings, pictures and simple tables are kept, and they flow to fit the reader\'s screen. The fixed page layout is given up, because an e-book has none.'
  if (a.group === 'ebook') return to === 'pdf' ? 'Chapters, pictures and text styles are kept, and the text is laid out on A4 pages.' : 'Chapters, pictures, the cover and text styles are kept. Books with copy protection cannot be converted.'
  if (b.group === 'image') return 'Each page becomes a sharp picture. 300 dots per inch is print quality, and 600 is there if you need more.'
  if (to === 'txt') return 'Only the words are kept. Tables become lines with gaps between the cells.'
  if (to === 'md') return 'Headings, lists, links, tables and emphasis are kept. Pictures are saved as files next to the text.'
  if (to === 'epub') return 'Headings become chapters, and pictures, lists, tables and emphasis are kept. The reader\'s app decides on the font and the size.'
  if (from === 'txt') return 'Every word and line break is kept, in a clean font that is easy to read.'
  if (from === 'md') return 'Headings, lists, tables, code blocks and links all come out formatted.'
  if (from === 'html') return 'Text, headings, tables, colours, boxes and pictures stored in the file are kept. Pictures that the page loads from the internet are left out.'
  return 'Text, fonts, styles, pictures, tables and page layout are carried over. Small shifts are possible where a font is not free to use: a lookalike with the same widths takes its place.'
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
