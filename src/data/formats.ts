/* Every file type ATA knows, and what each can become. Pure data: the code that does the work is in lib/convert.
   A pair belongs here only if its result opens and is useful. tests/convert covers the rules. */
import type { Options } from '../types'
import type { Field } from './tools'

export type Group = 'image' | 'pdf' | 'document' | 'slides' | 'sheet' | 'data' | 'ebook' | 'mail' | 'contacts' | 'video' | 'audio' | 'subtitles' | 'archive' | 'font' | 'other'

export const groups: { id: Group; name: string; stock: string }[] = [
  { id: 'pdf', name: 'PDF', stock: 'var(--pink)' },
  { id: 'document', name: 'Documents', stock: 'var(--sky)' },
  { id: 'image', name: 'Images', stock: 'var(--canary)' },
  { id: 'slides', name: 'Slides', stock: 'var(--tangerine)' },
  { id: 'sheet', name: 'Spreadsheets', stock: 'var(--mint)' },
  { id: 'data', name: 'Data', stock: 'var(--aqua)' },
  { id: 'ebook', name: 'E-books', stock: 'var(--buff)' },
  { id: 'video', name: 'Video', stock: 'var(--lilac)' },
  { id: 'audio', name: 'Audio', stock: 'var(--aqua)' },
  { id: 'archive', name: 'Archives', stock: 'var(--buff)' },
  { id: 'subtitles', name: 'Subtitles', stock: 'var(--lilac)' },
  { id: 'font', name: 'Fonts', stock: 'var(--pink)' },
  { id: 'mail', name: 'Email', stock: 'var(--sky)' },
  { id: 'contacts', name: 'Contacts and calendars', stock: 'var(--mint)' },
  { id: 'other', name: 'Anything else', stock: 'var(--aqua)' },
]
export const groupOf = new Map(groups.map((g) => [g.id, g]))

export interface Format {
  id: string
  /** Short label: JPG, Word, MP4. */
  name: string
  /** What it is, in a few words. */
  what: string
  group: Group
  /** File endings, the usual one first. */
  ext: string[]
  words?: string
}

const f = (group: Group, id: string, name: string, what: string, ext: string[] = [id], words = ''): Format => ({ id, name, what, group, ext, words })

export const formats: Format[] = [
  f('pdf', 'pdf', 'PDF', 'Portable document', ['pdf', 'ai']),

  f('document', 'docx', 'Word', 'Word document, DOCX', ['docx', 'docm', 'dotx', 'dotm'], 'microsoft docx doc'),
  f('document', 'doc', 'DOC', 'Word 97 to 2003 document', ['doc', 'dot', 'wri'], 'microsoft old word'),
  f('document', 'odt', 'ODT', 'LibreOffice and OpenOffice document', ['odt', 'ott', 'fodt', 'sxw'], 'opendocument writer'),
  f('document', 'rtf', 'RTF', 'Rich text, opens in any word processor', ['rtf'], 'wordpad textedit'),
  f('document', 'txt', 'Text', 'Plain text, TXT', ['txt', 'text', 'log', 'ini', 'conf', 'cfg', 'nfo', 'me', 'tex', 'js', 'ts', 'java', 'c', 'cpp', 'h', 'cs', 'css', 'sh', 'sql', 'php', 'rb', 'go', 'rs', 'swift', 'kt', 'bat', 'ps1', 'lua', 'r', 'pl'], 'txt notepad plain'),
  f('document', 'md', 'Markdown', 'Markdown text, MD', ['md', 'markdown', 'mdown', 'mkd'], 'readme'),
  f('document', 'html', 'HTML', 'Web page', ['html', 'htm', 'xhtml'], 'web site page'),
  f('document', 'ipynb', 'Notebook', 'Jupyter notebook, IPYNB', ['ipynb'], 'jupyter colab python'),

  f('slides', 'pptx', 'PowerPoint', 'PowerPoint slides, PPTX', ['pptx', 'pptm', 'ppsx', 'potx', 'ppsm', 'potm'], 'microsoft presentation deck keynote'),
  f('slides', 'ppt', 'PPT', 'PowerPoint 97 to 2003 slides', ['ppt', 'pps', 'pot'], 'microsoft presentation deck old'),
  f('slides', 'odp', 'ODP', 'LibreOffice and OpenOffice slides', ['odp', 'otp', 'fodp', 'sxi'], 'opendocument impress presentation'),

  f('sheet', 'xlsx', 'Excel', 'Excel workbook, XLSX', ['xlsx', 'xlsm', 'xltx', 'xltm'], 'microsoft spreadsheet table'),
  f('sheet', 'xls', 'XLS', 'Excel 97 to 2003 workbook', ['xls', 'xlt', 'xlr'], 'microsoft spreadsheet old works'),
  f('sheet', 'xlsb', 'XLSB', 'Excel binary workbook', ['xlsb']),
  f('sheet', 'ods', 'ODS', 'LibreOffice and OpenOffice spreadsheet', ['ods', 'ots', 'fods', 'sxc'], 'opendocument calc'),
  f('sheet', 'csv', 'CSV', 'Table as text, split by commas', ['csv'], 'comma table google sheets'),
  f('sheet', 'tsv', 'TSV', 'Table as text, split by tabs', ['tsv', 'tab'], 'tab table'),
  f('sheet', 'dbf', 'DBF', 'dBase table', ['dbf'], 'dbase foxpro'),

  f('data', 'json', 'JSON', 'Data for apps and code', ['json', 'webmanifest'], 'api javascript'),
  f('data', 'jsonl', 'JSON Lines', 'One JSON record on each line', ['jsonl', 'ndjson'], 'ndjson'),
  f('data', 'yaml', 'YAML', 'Settings and data', ['yaml', 'yml'], 'yml config'),
  f('data', 'xml', 'XML', 'Data in tags', ['xml', 'plist', 'xsd', 'rss', 'atom'], 'feed'),
  f('data', 'toml', 'TOML', 'Settings', ['toml'], 'config'),
  f('data', 'geojson', 'GeoJSON', 'Map data for the web', ['geojson'], 'map gis'),
  f('data', 'gpx', 'GPX', 'Routes and tracks from a GPS', ['gpx'], 'strava garmin map route'),
  f('data', 'kml', 'KML', 'Google Earth places and routes', ['kml', 'kmz'], 'google earth map kmz'),

  f('image', 'jpg', 'JPG', 'Photos, opens everywhere', ['jpg', 'jpeg', 'jpe', 'jfif', 'pjpeg', 'pjp', 'mpo'], 'jpeg photo picture'),
  f('image', 'png', 'PNG', 'Sharp graphics, can be see-through', ['png'], 'picture screenshot transparent'),
  f('image', 'webp', 'WebP', 'Small pictures for websites', ['webp'], 'web google'),
  f('image', 'heic', 'HEIC', 'iPhone photos', ['heic', 'heif', 'hif', 'heics'], 'heif iphone apple photo'),
  f('image', 'avif', 'AVIF', 'Very small pictures for websites', ['avif', 'avifs'], 'web'),
  f('image', 'jxl', 'JPEG XL', 'New format with high quality, JXL', ['jxl'], 'jxl'),
  f('image', 'gif', 'GIF', 'Short moving pictures, 256 colours', ['gif'], 'animation meme'),
  f('image', 'apng', 'APNG', 'Moving PNG in full colour', ['apng'], 'animation'),
  f('image', 'tiff', 'TIFF', 'Print and scans, no loss', ['tiff', 'tif'], 'scan print tif'),
  f('image', 'svg', 'SVG', 'Shapes that stay sharp at any size', ['svg', 'svgz'], 'vector logo illustrator'),
  f('image', 'bmp', 'BMP', 'Windows bitmap', ['bmp', 'dib'], 'paint windows'),
  f('image', 'ico', 'ICO', 'Windows and website icons', ['ico', 'cur'], 'favicon icon'),
  f('image', 'icns', 'ICNS', 'Mac icons', ['icns'], 'mac icon'),
  f('image', 'psd', 'PSD', 'Photoshop', ['psd', 'psb'], 'adobe photoshop'),
  f('image', 'xcf', 'XCF', 'GIMP', ['xcf'], 'gimp'),
  f('image', 'raw', 'Camera RAW', 'DNG, CR2, CR3, NEF, ARW and other camera files', ['dng', 'cr2', 'cr3', 'crw', 'nef', 'nrw', 'arw', 'sr2', 'srf', 'raf', 'rw2', 'orf', 'pef', 'srw', '3fr', 'fff', 'erf', 'kdc', 'dcr', 'k25', 'mrw', 'x3f', 'iiq', 'mef', 'mos', 'rwl', 'raw'], 'canon nikon sony fuji panasonic olympus pentax leica hasselblad adobe dng'),
  f('image', 'jp2', 'JPEG 2000', 'Archives and medical scans, JP2', ['jp2', 'j2k', 'jpf', 'jpx', 'j2c', 'jpc'], 'jp2'),
  f('image', 'tga', 'TGA', 'Game textures', ['tga', 'icb', 'vda', 'vst'], 'targa game'),
  f('image', 'dds', 'DDS', 'Game textures', ['dds'], 'directx game'),
  f('image', 'exr', 'EXR', 'Film and 3D, very wide range of light', ['exr'], 'openexr hdr'),
  f('image', 'hdr', 'HDR', 'Photos with a very wide range of light', ['hdr', 'rgbe'], 'radiance'),
  f('image', 'ppm', 'PPM', 'Simple bitmap', ['ppm', 'pgm', 'pbm', 'pnm', 'pam'], 'netpbm pgm'),
  f('image', 'pcx', 'PCX', 'Old PC Paintbrush pictures', ['pcx', 'dcx'], 'paintbrush dos'),
  f('image', 'qoi', 'QOI', 'Fast picture format', ['qoi']),
  f('image', 'emf', 'EMF and WMF', 'Windows drawings', ['emf', 'wmf'], 'windows metafile clipart'),

  f('ebook', 'epub', 'EPUB', 'E-book for phones, tablets and Kindle', ['epub'], 'book kobo apple books'),
  f('ebook', 'mobi', 'MOBI', 'Older Kindle book', ['mobi', 'prc'], 'kindle amazon book'),
  f('ebook', 'azw3', 'AZW3', 'Kindle book', ['azw3', 'azw'], 'kindle amazon book kf8'),
  f('ebook', 'fb2', 'FB2', 'FictionBook', ['fb2'], 'fictionbook'),
  f('ebook', 'cbz', 'CBZ', 'Comic book', ['cbz', 'cbr', 'cb7', 'cbt'], 'comic cbr manga'),

  f('mail', 'eml', 'EML', 'Saved email', ['eml', 'mht', 'emlx'], 'email mail thunderbird'),
  f('mail', 'msg', 'MSG', 'Saved Outlook email', ['msg'], 'email mail outlook'),
  f('contacts', 'vcf', 'VCF', 'Contact cards', ['vcf', 'vcard'], 'vcard contacts phone address'),
  f('contacts', 'ics', 'ICS', 'Calendar events', ['ics', 'ical', 'ifb'], 'calendar ical events'),

  f('video', 'mp4', 'MP4', 'Plays almost everywhere', ['mp4', 'f4v'], 'video h264 movie'),
  f('video', 'mov', 'MOV', 'iPhone and Mac video', ['mov', 'qt'], 'quicktime apple iphone video'),
  f('video', 'mkv', 'MKV', 'Films with several tracks', ['mkv'], 'matroska video'),
  f('video', 'webm', 'WebM', 'Video for websites', ['webm'], 'web video vp9'),
  f('video', 'avi', 'AVI', 'Older Windows video', ['avi', 'divx'], 'windows video xvid'),
  f('video', 'wmv', 'WMV', 'Windows Media video', ['wmv', 'asf'], 'windows media video'),
  f('video', 'm4v', 'M4V', 'Apple video', ['m4v'], 'apple itunes video'),
  f('video', 'mpg', 'MPG', 'DVD-style video', ['mpg', 'mpeg', 'vob', 'm2v', 'mpe'], 'mpeg dvd vob video'),
  f('video', 'ts', 'TS', 'TV recordings and camcorders', ['m2ts', 'mts', 'm2t', 'tts'], 'mts avchd camcorder video'),
  f('video', 'flv', 'FLV', 'Flash video', ['flv'], 'flash video'),
  f('video', '3gp', '3GP', 'Video from older phones', ['3gp', '3g2', '3gpp'], 'phone video'),
  f('video', 'ogv', 'OGV', 'Open video, Ogg Theora', ['ogv', 'ogm'], 'ogg theora video'),
  f('video', 'rm', 'RealVideo', 'Old RealPlayer video', ['rm', 'rmvb'], 'realplayer rmvb'),
  f('video', 'dv', 'DV and MXF', 'Video from cameras and studios', ['dv', 'mxf', 'mjpeg', 'mjpg', 'y4m', 'nut', 'wtv'], 'camera mxf broadcast'),

  f('audio', 'mp3', 'MP3', 'Plays almost everywhere', ['mp3', 'mp2', 'mpga'], 'music sound'),
  f('audio', 'wav', 'WAV', 'Full quality, large', ['wav', 'wave', 'w64', 'rf64'], 'sound studio lossless'),
  f('audio', 'flac', 'FLAC', 'Full quality, about half the size of WAV', ['flac'], 'lossless music'),
  f('audio', 'm4a', 'M4A', 'Apple and phone audio', ['m4a', 'm4b', 'mp4a'], 'apple itunes music voice memo audiobook'),
  f('audio', 'aac', 'AAC', 'Plain AAC sound', ['aac', 'adts'], 'music'),
  f('audio', 'ogg', 'OGG', 'Open format, used in games', ['ogg', 'oga', 'spx'], 'vorbis music'),
  f('audio', 'opus', 'Opus', 'Voice notes, very small', ['opus'], 'whatsapp voice note'),
  f('audio', 'wma', 'WMA', 'Windows Media audio', ['wma'], 'windows media music'),
  f('audio', 'aiff', 'AIFF', 'Full quality on a Mac', ['aiff', 'aif', 'aifc'], 'apple lossless'),
  f('audio', 'amr', 'AMR', 'Recordings from older phones', ['amr', 'awb', 'gsm'], 'voice recording'),
  f('audio', 'ac3', 'AC3', 'Surround sound from discs', ['ac3', 'eac3', 'dts', 'mka'], 'dolby dts'),
  f('audio', 'caf', 'CAF', 'Apple Core Audio', ['caf'], 'apple'),
  f('audio', 'm4r', 'M4R', 'iPhone ringtone', ['m4r'], 'ringtone iphone'),
  f('audio', 'ape', 'APE and others', 'APE, WavPack, TTA, AU, VOC and DSF', ['ape', 'wv', 'tta', 'au', 'snd', 'voc', 'dsf', 'dff', 'ra', 'mpc', 'shn', 'tak'], 'monkey wavpack lossless'),

  f('archive', 'zip', 'ZIP', 'Opens on any computer or phone', ['zip', 'jar', 'apk', 'xpi', 'war'], 'compressed folder'),
  f('archive', '7z', '7Z', 'Smallest size, 7-Zip', ['7z'], '7zip compressed'),
  f('archive', 'rar', 'RAR', 'WinRAR archive', ['rar'], 'winrar compressed'),
  f('archive', 'tar', 'TAR', 'One uncompressed bundle', ['tar'], 'linux'),
  f('archive', 'tgz', 'TAR.GZ', 'Linux and Mac bundle', ['tar.gz', 'tgz', 'gz'], 'gzip linux tgz'),
  f('archive', 'tbz', 'TAR.BZ2', 'Linux bundle, smaller', ['tar.bz2', 'tbz2', 'tbz', 'bz2'], 'bzip2 linux'),
  f('archive', 'txz', 'TAR.XZ', 'Linux bundle, smallest', ['tar.xz', 'txz', 'xz', 'tar.zst', 'zst', 'lzma'], 'xz linux zstd'),
  f('archive', 'iso', 'ISO and others', 'ISO, CAB, ARJ, LZH, CPIO, DEB and RPM', ['iso', 'cab', 'arj', 'lzh', 'lha', 'cpio', 'deb', 'rpm', 'dmg', 'wim', 'z', 'msi'], 'disc image cab'),

  f('subtitles', 'srt', 'SRT', 'Subtitles, works in any player', ['srt'], 'subtitle caption'),
  f('subtitles', 'vtt', 'VTT', 'Subtitles for websites', ['vtt'], 'webvtt subtitle caption'),
  f('subtitles', 'ass', 'ASS', 'Styled subtitles', ['ass', 'ssa'], 'ssa subtitle anime'),
  f('subtitles', 'sbv', 'SBV', 'YouTube captions', ['sbv'], 'youtube subtitle caption'),

  f('font', 'ttf', 'TTF', 'Font for computers', ['ttf'], 'truetype font'),
  f('font', 'otf', 'OTF', 'Font for computers, OpenType', ['otf'], 'opentype font'),
  f('font', 'woff', 'WOFF', 'Font for older websites', ['woff'], 'web font'),
  f('font', 'woff2', 'WOFF2', 'Font for websites, smallest', ['woff2'], 'web font'),
]
export const formatById = new Map(formats.map((x) => [x.id, x]))
export const nameOf = (id: string) => formatById.get(id)?.name ?? id.toUpperCase()

/** "a" or "an", by how the name is said aloud: an MP4, a HEIC, an SVG. */
export const article = (name: string) => (/^(A[A-Z]|MP\d|MPG|MKV|M4|MSG|O[A-Z]|Opus|E[A-Z]|Excel|EMF|RTF|HTML|HTM|X[A-Z]|S[RVB]|I[CS]|F[BL]V?\d?$|FLV)/.test(name) && !/^FLAC/.test(name) ? 'an' : 'a')

const byExt = new Map(formats.flatMap((x) => x.ext.map((e) => [e, x.id] as const)).reverse())
byExt.set('mts', 'ts')

/** Types people ask for that no code in a browser reads well yet, and what to do instead. */
export const cannot: Record<string, string> = {
  pages: 'In Pages, choose File, Export To, then PDF or Word, and convert that file here.',
  numbers: 'In Numbers, choose File, Export To, then Excel or CSV, and convert that file here.',
  key: 'In Keynote, choose File, Export To, then PDF or PowerPoint, and convert that file here.',
  vsd: 'In Visio, save the drawing as PDF or SVG, and convert that file here.',
  vsdx: 'In Visio, save the drawing as PDF or SVG, and convert that file here.',
  pub: 'In Publisher, save the file as PDF, and convert that file here.',
  wpd: 'Open it in LibreOffice or WordPerfect, save it as DOCX or PDF, and convert that file here.',
  one: 'In OneNote, export the page as PDF or Word, and convert that file here.',
  eps: 'Save it as PDF or SVG in the program that made it, and convert that file here.',
  ps: 'Save it as PDF in the program that made it, and convert that file here.',
  djvu: 'Print it to PDF from your DjVu reader, and convert that file here.',
  indd: 'In InDesign, export the file as PDF, and convert that file here.',
  cdr: 'In CorelDRAW, export the drawing as PDF or SVG, and convert that file here.',
  dwg: 'In your CAD program, export the drawing as PDF or SVG, and convert that file here.',
  dxf: 'In your CAD program, export the drawing as PDF or SVG, and convert that file here.',
  sketch: 'In Sketch, export the drawing as PDF or SVG, and convert that file here.',
  fig: 'In Figma, export the frame as PDF or SVG, and convert that file here.',
}

/** The ending of a file name, in lower case. "backup.tar.gz" gives "tar.gz". */
export const endingOf = (name: string) => (/\.(tar\.(?:gz|bz2|xz|zst))$/i.exec(name) ?? /\.([^.\s/]{1,12})$/.exec(name))?.[1].toLowerCase() ?? ''
export const formatOfName = (name: string) => byExt.get(endingOf(name)) ?? null

const images = ['jpg', 'png', 'webp', 'avif', 'jxl', 'gif', 'tiff', 'bmp', 'ico', 'svg', 'psd', 'jp2', 'tga', 'dds', 'exr', 'hdr', 'ppm', 'pcx', 'qoi']
const pageImages = ['jpg', 'png', 'webp', 'tiff', 'avif', 'jxl', 'gif', 'bmp', 'psd', 'svg']
const films = ['mp4', 'mov', 'mkv', 'webm', 'avi', 'wmv', 'm4v', 'mpg', 'ts', 'flv', '3gp', 'ogv']
const sounds = ['mp3', 'wav', 'flac', 'm4a', 'aac', 'ogg', 'opus', 'wma', 'aiff', 'ac3', 'caf', 'm4r']
const writing = ['pdf', 'docx', 'doc', 'odt', 'rtf', 'html', 'md', 'txt', 'epub']
const tables = ['xlsx', 'csv', 'tsv', 'ods', 'xls', 'json', 'jsonl', 'yaml', 'xml', 'html', 'md', 'pdf']
const maps = ['geojson', 'gpx', 'kml', 'csv', 'xlsx', 'json']

const to: Record<Group, string[]> = {
  pdf: ['docx', 'pptx', 'xlsx', 'jpg', 'png', 'txt', 'md', 'html', 'epub', 'doc', 'odt', 'rtf', 'ppt', 'odp', 'csv', 'ods', 'xls', ...pageImages.slice(2)],
  document: [...writing, 'pptx', ...pageImages],
  slides: ['pdf', 'pptx', 'ppt', 'odp', 'docx', 'txt', 'md', 'html', ...pageImages],
  sheet: tables,
  data: ['json', 'jsonl', 'yaml', 'xml', 'toml', 'csv', 'tsv', 'xlsx', 'html', 'md'],
  image: [...images, 'pdf', 'docx', 'pptx', 'txt'],
  ebook: writing,
  mail: ['pdf', 'html', 'docx', 'txt', 'md', 'rtf', 'odt', 'epub'],
  contacts: ['csv', 'xlsx', 'json', 'tsv', 'ods', 'pdf', 'html', 'md'],
  video: [...films, 'gif', 'webp', ...sounds, 'jpg', 'png'],
  audio: [...sounds, 'mp4'],
  subtitles: ['srt', 'vtt', 'ass', 'sbv', 'txt', 'csv', 'docx', 'pdf'],
  archive: ['zip', '7z', 'tar', 'tgz', 'tbz', 'txz'],
  font: ['ttf', 'otf', 'woff', 'woff2'],
  other: [],
}
const special: Record<string, string[]> = {
  csv: [...tables, 'vcf'],
  xlsx: [...tables, 'vcf'],
  geojson: maps,
  gpx: maps,
  kml: maps,
  cbz: ['pdf', 'cbz', 'zip', '7z', 'jpg'],
  ipynb: ['html', 'pdf', 'md', 'py', 'docx', 'txt', 'odt', 'rtf', 'epub'],
  gif: [...images, 'apng', 'mp4', 'webm', 'mov', 'pdf', 'docx', 'pptx', 'txt'],
  apng: [...images, 'mp4', 'webm', 'mov', 'pdf', 'docx', 'pptx', 'txt'],
  webp: [...images, 'apng', 'mp4', 'webm', 'pdf', 'docx', 'pptx', 'txt'],
  emf: ['png', 'pdf', 'jpg', 'webp', 'tiff', 'bmp', 'gif'],
  // A font drawn with one kind of curve cannot be renamed into the other kind.
  ttf: ['woff2', 'woff'],
  otf: ['woff2', 'woff'],
}
formats.push(f('document', 'py', 'Python', 'Python script', ['py'], 'code'))
formatById.set('py', formats.at(-1)!)
byExt.set('py', 'py')

/** What a file of this type can become. Any file at all can go into a ZIP. */
export function targetsFor(id: string | null): string[] {
  const from = id && formatById.get(id)
  if (!from) return ['zip']
  const list = (special[from.id] ?? to[from.group]).filter((t) => t !== from.id)
  return [...new Set(from.group === 'archive' ? list : [...list, 'zip'])]
}
export const canConvert = (from: string, target: string) => targetsFor(from).includes(target)

/** The likeliest wish for each type, offered first. */
const wish: Record<string, string> = { pdf: 'docx', png: 'jpg', jpg: 'png', csv: 'xlsx', xlsx: 'csv', json: 'csv', mp4: 'mp3', wav: 'mp3', mp3: 'wav', gif: 'mp4', epub: 'pdf', srt: 'vtt', zip: '7z', '7z': 'zip', rar: 'zip', ttf: 'woff2', html: 'pdf', gpx: 'kml', kml: 'gpx' }
const wishes: Partial<Record<Group, string>> = { image: 'jpg', document: 'pdf', slides: 'pdf', sheet: 'xlsx', data: 'json', ebook: 'pdf', mail: 'pdf', contacts: 'xlsx', video: 'mp4', audio: 'mp3', archive: 'zip', subtitles: 'srt', font: 'ttf' }
export function likely(from: string | null): string {
  const list = targetsFor(from)
  const first = (from && (wish[from] ?? wishes[formatById.get(from)?.group ?? 'other'])) || 'zip'
  return list.includes(first) ? first : list[0]
}

/** Types these files can all become. */
export function sharedTargets(froms: (string | null)[]): string[] {
  const [first, ...rest] = [...new Set(froms)]
  if (first === undefined) return []
  // In a mix, a file that already has the wanted type is passed on as it is.
  return [...targetsFor(first), ...(rest.length && first ? [first] : [])].filter((t) => rest.every((r) => r === t || targetsFor(r).includes(t)))
}

/* Options for a conversion, in the same form the tools use. */
const quality = (value: string, best: string): Field => ({
  key: 'quality', label: 'Quality', type: 'cards', value,
  choices: [{ value: 'best', label: 'Best', help: best }, { value: 'good', label: 'Good', help: 'Hard to tell apart, and much smaller' }, { value: 'small', label: 'Small', help: 'For email and messages' }],
})
const lossy = new Set(['jpg', 'webp', 'avif', 'jxl', 'jp2'])
const flat = new Set(['jpg', 'bmp', 'ppm', 'pcx', 'hdr'])
const clear = new Set(['png', 'webp', 'gif', 'svg', 'avif', 'jxl', 'psd', 'xcf', 'tiff', 'ico', 'icns', 'apng', 'tga', 'dds', 'exr', 'qoi', 'jp2', 'heic'])
const many = new Set(['gif', 'apng', 'webp', 'tiff', 'avif'])
const sides: Field = {
  key: 'side', label: 'Size', type: 'select', value: '0',
  choices: [{ value: '0', label: 'Keep the original size' }, { value: '3840', label: 'Up to 3840 pixels' }, { value: '2560', label: 'Up to 2560 pixels' }, { value: '1920', label: 'Up to 1920 pixels' }, { value: '1280', label: 'Up to 1280 pixels' }, { value: '800', label: 'Up to 800 pixels' }],
}
const dpi: Field = {
  key: 'dpi', label: 'Sharpness', type: 'segmented', value: '300', help: 'In dots per inch. 300 is print quality.',
  choices: [{ value: '150', label: '150' }, { value: '300', label: '300' }, { value: '600', label: '600' }],
}
const trim: Field[] = [
  { key: 'start', label: 'Start at second', type: 'number', value: 0, min: 0, max: 86400 },
  { key: 'length', label: 'Seconds to keep, 0 for all', type: 'number', value: 0, min: 0, max: 86400 },
]
const paperPick: Field[] = [
  { key: 'size', label: 'Page size', type: 'select', value: 'fit', choices: [{ value: 'fit', label: 'Same as image' }, { value: 'a4', label: 'A4' }, { value: 'letter', label: 'US Letter' }] },
  { key: 'combine', label: 'Put all images in one PDF', type: 'toggle', value: true },
]
export const wordLayout: Field = {
  key: 'layout', label: 'Layout', type: 'cards', value: 'auto',
  choices: [
    { value: 'auto', label: 'Automatic', help: 'Picks the best way for each page' },
    { value: 'same', label: 'Looks the same', help: 'Text sits in boxes, exactly where it was' },
    { value: 'flow', label: 'Easy to edit', help: 'Text flows from page to page. Complex pages can shift' },
  ],
}

export function optionsFor(from: string, target: string): Field[] {
  const source = formatById.get(from)?.group
  const goal = formatById.get(target)?.group
  const out: Field[] = []
  if (source === 'archive') return /^(zip|7z|rar|iso)$/.test(from) ? [{ key: 'password', label: 'Password', type: 'password', value: '', placeholder: 'Only if the archive is locked' }] : []
  if (target === 'zip') return []
  if (source === 'image' && goal === 'image') {
    if (target === 'svg') return [{ key: 'colors', label: 'Colours', type: 'slider', value: 24, min: 2, max: 64, help: 'More colours follow the picture more closely and make a larger file.' }]
    if (lossy.has(target)) out.push(quality('best', target === 'jpg' ? 'Looks like the original' : 'Every pixel stays the same where possible'))
    if (from === 'svg') out.push({ ...sides, label: 'Longest side', value: '2560', choices: (sides as { choices: { value: string; label: string }[] }).choices.filter((c) => c.value !== '0').map((c) => ({ ...c, label: `${c.value} pixels` })) } as Field)
    else if (target !== 'ico') out.push(sides)
    if (flat.has(target) && clear.has(from)) out.push({ key: 'back', label: 'Colour behind see-through parts', type: 'color', value: '#ffffff' })
    if (many.has(from) && !many.has(target)) out.push({ key: 'every', label: from === 'tiff' ? 'Save every page' : 'Save every frame', type: 'toggle', value: from === 'tiff' })
    if (/^(jpg|png|webp|tiff|avif|jxl|jp2)$/.test(target)) out.push({ key: 'details', label: 'Keep photo details', type: 'toggle', value: true, help: 'Date, camera and place, if the photo has them. Turn off before you share a photo in public.' })
    return out
  }
  if (source === 'image' && target === 'pdf') return from === 'svg' || from === 'emf' ? [] : paperPick
  if (goal === 'image') {
    if (source === 'video' && (target === 'gif' || target === 'webp'))
      return [{ key: 'width', label: 'Width', type: 'select', value: '640', choices: [{ value: '0', label: 'Keep the original width' }, { value: '1080', label: '1080 pixels' }, { value: '640', label: '640 pixels' }, { value: '480', label: '480 pixels' }, { value: '320', label: '320 pixels' }] }, { key: 'fps', label: 'Frames per second', type: 'segmented', value: '15', choices: [{ value: '10', label: '10' }, { value: '15', label: '15' }, { value: '25', label: '25' }] }, ...trim]
    if (source === 'video') return [{ key: 'gap', label: 'Save a picture every', type: 'number', value: 1, min: 1, max: 3600, help: 'Seconds between pictures.' }, ...trim]
    if (source !== 'ebook') return [dpi]
    return []
  }
  if (goal === 'video') {
    if (source === 'audio') return []
    out.push(quality('best', 'Copied without any loss where the new type allows it'))
    if (source === 'video') {
      out.push({ key: 'height', label: 'Size', type: 'select', value: '0', choices: [{ value: '0', label: 'Keep the original size' }, { value: '1080', label: '1080p' }, { value: '720', label: '720p' }, { value: '480', label: '480p' }] })
      if (/^(mp4|mov|m4v)$/.test(target)) out.push({ key: 'everywhere', label: 'Play on any device', type: 'toggle', value: false, help: 'Encodes newer video, such as HEVC from an iPhone, again as H.264. Takes longer.' })
      out.push(...trim)
    }
    return out
  }
  if (goal === 'audio') return [...(/^(wav|flac|aiff|caf)$/.test(target) ? [] : [quality('best', 'Copied without any loss where the new type allows it')]), ...trim]
  if (source === 'pdf' && /^(docx|doc|odt|rtf)$/.test(target)) return [wordLayout]
  if (source === 'sheet' && target === 'pdf') return [{ key: 'onePage', label: 'Fit each sheet on one page', type: 'toggle', value: false, help: 'Good for wide tables. The page grows to fit the sheet.' }]
  return []
}
export const startOptions = (fields: Field[]): Options => Object.fromEntries(fields.flatMap((x) => ('value' in x ? [[x.key, x.value]] : [])))

/** Pairs with a page of their own: what people search for most. Pairs that a PDF tool already covers are left out. */
export const popular: [from: string, to: string][] = [
  ['heic', 'jpg'], ['heic', 'png'], ['heic', 'pdf'], ['webp', 'jpg'], ['webp', 'png'], ['png', 'jpg'], ['jpg', 'png'], ['jpg', 'webp'], ['png', 'webp'], ['png', 'svg'], ['png', 'ico'], ['svg', 'png'], ['svg', 'pdf'], ['avif', 'jpg'], ['tiff', 'jpg'], ['tiff', 'pdf'], ['raw', 'jpg'], ['psd', 'png'], ['gif', 'mp4'],
  ['mp4', 'mp3'], ['mp4', 'gif'], ['mov', 'mp4'], ['mkv', 'mp4'], ['webm', 'mp4'], ['avi', 'mp4'], ['wmv', 'mp4'], ['mp4', 'webm'], ['mp4', 'wav'],
  ['wav', 'mp3'], ['mp3', 'wav'], ['m4a', 'mp3'], ['flac', 'mp3'], ['ogg', 'mp3'], ['opus', 'mp3'], ['aac', 'mp3'], ['wma', 'mp3'], ['mp3', 'm4r'],
  ['epub', 'pdf'], ['mobi', 'epub'], ['mobi', 'pdf'], ['azw3', 'epub'], ['docx', 'epub'], ['pdf', 'epub'], ['cbz', 'pdf'],
  ['doc', 'docx'], ['docx', 'odt'], ['odt', 'docx'], ['odt', 'pdf'], ['rtf', 'docx'], ['docx', 'txt'], ['docx', 'md'], ['md', 'docx'], ['md', 'pdf'], ['md', 'html'], ['html', 'docx'], ['txt', 'pdf'], ['docx', 'jpg'], ['ppt', 'pptx'], ['pptx', 'jpg'], ['ipynb', 'pdf'],
  ['xlsx', 'csv'], ['csv', 'xlsx'], ['xls', 'xlsx'], ['ods', 'xlsx'], ['json', 'csv'], ['csv', 'json'], ['xlsx', 'json'], ['xml', 'json'], ['yaml', 'json'], ['xml', 'xlsx'],
  ['eml', 'pdf'], ['msg', 'pdf'], ['vcf', 'csv'], ['srt', 'vtt'], ['vtt', 'srt'], ['rar', 'zip'], ['7z', 'zip'], ['ttf', 'woff2'], ['woff2', 'ttf'], ['gpx', 'kml'],
]
export const slugOf = (from: string, target: string) => `${from === 'xlsx' ? 'excel' : from === 'docx' ? 'word' : from === 'pptx' ? 'powerpoint' : from}-to-${target === 'xlsx' ? 'excel' : target === 'docx' ? 'word' : target === 'pptx' ? 'powerpoint' : target}`
export const pairOf = new Map(popular.map((p) => [slugOf(...p), p]))
