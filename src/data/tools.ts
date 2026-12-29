import type { FileKind, Job, Options } from '../types'
import { formatById, formatOfName, formats, wordLayout } from './formats'

export type CategoryId = 'organize' | 'optimize' | 'to-pdf' | 'from-pdf' | 'edit' | 'security' | 'insights'

export const categories: { id: CategoryId; name: string }[] = [
  { id: 'organize', name: 'Organize' },
  { id: 'optimize', name: 'Optimize' },
  { id: 'to-pdf', name: 'Convert to PDF' },
  { id: 'from-pdf', name: 'Convert from PDF' },
  { id: 'edit', name: 'Edit' },
  { id: 'security', name: 'Security' },
  { id: 'insights', name: 'Insights' },
]

interface Choice {
  value: string
  label: string
  help?: string
}

interface Base {
  key: string
  label: string
  help?: string
  when?: (o: Options) => boolean
}

export type Field =
  | (Base & { type: 'segmented' | 'cards' | 'select'; choices: Choice[]; value: string })
  | (Base & { type: 'text' | 'password' | 'color' | 'image'; value: string; placeholder?: string })
  | (Base & { type: 'number' | 'slider'; value: number; min: number; max: number; step?: number; unit?: string })
  | (Base & { type: 'toggle'; value: boolean })
  | (Base & { type: 'position'; value: string; rows: ('top' | 'middle' | 'bottom')[] })
  | (Base & { type: 'pages'; value: string; placeholder?: string })
  | (Base & { type: 'ranges' })

export type Workspace = 'files' | 'pages' | 'organize' | 'stage' | 'forms' | 'compare'

export interface Tool {
  id: string
  name: string
  blurb: string
  category: CategoryId
  accept: FileKind
  /** Label printed on the tool's icon, or a lucide glyph name handled by ToolIcon. */
  glyph: string
  /** A paper colour of its own, instead of the one its label or category has. */
  stock?: string
  multiple?: boolean
  min?: number
  workspace: Workspace
  rotatable?: boolean
  action: string
  busy: string
  done: string
  hint?: string
  fields?: Field[]
  /** Returns a reason the job cannot run yet. */
  check?: (job: Job) => string | null
  next: string[]
  words?: string
  /** Can run unattended as a workflow step. */
  chain?: boolean
  /** Interface only: the job is simulated and produces no file. */
  preview?: boolean
}

const pageSetup: Field[] = [
  { key: 'size', label: 'Page size', type: 'select', value: 'a4', choices: [{ value: 'a4', label: 'A4' }, { value: 'letter', label: 'US Letter' }, { value: 'legal', label: 'US Legal' }] },
  { key: 'orientation', label: 'Orientation', type: 'segmented', value: 'portrait', choices: [{ value: 'portrait', label: 'Portrait' }, { value: 'landscape', label: 'Landscape' }] },
]

const imageSetup: Field[] = [
  { key: 'size', label: 'Page size', type: 'select', value: 'fit', choices: [{ value: 'fit', label: 'Same as image' }, { value: 'a4', label: 'A4' }, { value: 'letter', label: 'US Letter' }] },
  { key: 'orientation', label: 'Orientation', type: 'segmented', value: 'auto', when: (o) => o.size !== 'fit', choices: [{ value: 'auto', label: 'Auto' }, { value: 'portrait', label: 'Portrait' }, { value: 'landscape', label: 'Landscape' }] },
  { key: 'margin', label: 'Margin', type: 'segmented', value: '0', choices: [{ value: '0', label: 'None' }, { value: '18', label: 'Small' }, { value: '36', label: 'Large' }] },
  { key: 'combine', label: 'Put all images in one PDF', type: 'toggle', value: true },
]

const need = (n: number, what: string) => (job: Job) => (job.items.length < n ? `Add ${n === 1 ? 'a' : `at least ${n}`} ${what}` : null)
const needMarks = (what: string) => (job: Job) => (job.marks.length ? null : what)
const needPages = (job: Job) => (String(job.options.pages ?? '').trim() ? null : 'Choose at least one page')

export const tools: Tool[] = [
  // Organize
  {
    id: 'merge-pdf', name: 'Merge PDF', category: 'organize', accept: 'pdf', glyph: 'merge', multiple: true, min: 2, workspace: 'files', rotatable: true,
    blurb: 'Join several PDFs into one file, in the order you choose.',
    action: 'Merge PDF', busy: 'Merging your files', done: 'Your PDFs are merged', hint: 'Drag the files into the order you want.',
    fields: [{ key: 'even', label: 'Start each file on a new sheet', help: 'Adds a blank page after files with an odd page count, for two-sided printing.', type: 'toggle', value: false }],
    check: need(2, 'PDFs'), next: ['compress-pdf', 'page-numbers', 'protect-pdf', 'organize-pdf'], words: 'combine join append', chain: true,
  },
  {
    id: 'split-pdf', name: 'Split PDF', category: 'organize', accept: 'pdf', glyph: 'split', workspace: 'pages',
    blurb: 'Break one PDF into several files by page range.',
    action: 'Split PDF', busy: 'Splitting your file', done: 'Your PDF is split',
    fields: [
      { key: 'mode', label: 'Split by', type: 'segmented', value: 'ranges', choices: [{ value: 'ranges', label: 'Custom ranges' }, { value: 'every', label: 'Fixed size' }] },
      { key: 'ranges', label: 'Ranges', type: 'ranges', when: (o) => o.mode === 'ranges' },
      { key: 'every', label: 'Pages per file', type: 'number', value: 1, min: 1, max: 5000, when: (o) => o.mode === 'every' },
      { key: 'merge', label: 'Save all ranges as one PDF', type: 'toggle', value: false, when: (o) => o.mode === 'ranges' },
    ],
    next: ['merge-pdf', 'compress-pdf', 'pdf-to-jpg', 'protect-pdf'], words: 'separate divide burst',
  },
  {
    id: 'remove-pages', name: 'Remove pages', category: 'organize', accept: 'pdf', glyph: 'remove', workspace: 'pages',
    blurb: 'Pick the pages you do not need and save the rest.',
    action: 'Remove pages', busy: 'Removing pages', done: 'Those pages are gone', hint: 'Select the pages to remove. Hold Shift to select a run.',
    fields: [{ key: 'pages', label: 'Pages to remove', type: 'pages', value: '', placeholder: 'For example 2, 5-8' }],
    check: needPages, next: ['compress-pdf', 'page-numbers', 'organize-pdf', 'merge-pdf'], words: 'delete drop cut',
  },
  {
    id: 'extract-pages', name: 'Extract pages', category: 'organize', accept: 'pdf', glyph: 'extract', workspace: 'pages',
    blurb: 'Save chosen pages as a new PDF or as one file each.',
    action: 'Extract pages', busy: 'Extracting pages', done: 'Your pages are ready', hint: 'Select the pages to keep. Hold Shift to select a run.',
    fields: [
      { key: 'pages', label: 'Pages to extract', type: 'pages', value: '', placeholder: 'For example 1, 3-4' },
      { key: 'merge', label: 'Save as one PDF', type: 'toggle', value: true },
    ],
    check: needPages, next: ['merge-pdf', 'compress-pdf', 'pdf-to-jpg', 'sign-pdf'], words: 'pull copy pick',
  },
  {
    id: 'organize-pdf', name: 'Organize PDF', category: 'organize', accept: 'pdf', glyph: 'organize', multiple: true, workspace: 'organize',
    blurb: 'Reorder, rotate, delete and add pages across files.',
    action: 'Save PDF', busy: 'Rebuilding your file', done: 'Your PDF is organized', hint: 'Drag pages to reorder them. Add more files or blank pages at any time.',
    check: (j) => (j.pages.length ? null : 'Keep at least one page'),
    next: ['page-numbers', 'compress-pdf', 'watermark-pdf', 'protect-pdf'], words: 'sort reorder arrange move blank',
  },
  {
    id: 'scan-to-pdf', name: 'Scan to PDF', category: 'organize', accept: 'image', glyph: 'scan', multiple: true, workspace: 'files', rotatable: true,
    blurb: 'Photograph paper with your camera and get a clean PDF.',
    action: 'Create PDF', busy: 'Cleaning up your scans', done: 'Your scan is ready', hint: 'On a phone, the button opens your camera.',
    fields: [
      { key: 'filter', label: 'Look', type: 'segmented', value: 'document', choices: [{ value: 'document', label: 'Document' }, { value: 'grey', label: 'Grey' }, { value: 'photo', label: 'Photo' }] },
      ...imageSetup.map((f) => (f.key === 'size' ? ({ ...f, value: 'a4' } as Field) : f)),
    ],
    check: need(1, 'photo'), next: ['ocr-pdf', 'compress-pdf', 'merge-pdf', 'sign-pdf'], words: 'camera photo paper receipt',
  },

  // Optimize
  {
    id: 'compress-pdf', name: 'Compress PDF', category: 'optimize', accept: 'pdf', glyph: 'compress', multiple: true, workspace: 'files',
    blurb: 'Shrink file size while text stays sharp and selectable.',
    action: 'Compress PDF', busy: 'Compressing', done: 'Your PDF is compressed',
    fields: [
      {
        key: 'level', label: 'Compression level', type: 'cards', value: 'balanced',
        choices: [
          { value: 'strong', label: 'Strong', help: 'Smallest file. Photos lose some detail.' },
          { value: 'balanced', label: 'Balanced', help: 'Good quality at a much smaller size.' },
          { value: 'light', label: 'Light', help: 'Images are left alone. Only the file structure is packed.' },
        ],
      },
    ],
    check: need(1, 'PDF'), next: ['merge-pdf', 'protect-pdf', 'split-pdf', 'watermark-pdf'], words: 'shrink reduce smaller size optimise', chain: true,
  },
  {
    id: 'repair-pdf', name: 'Repair PDF', category: 'optimize', accept: 'pdf', glyph: 'repair', multiple: true, workspace: 'files',
    blurb: 'Rebuild a damaged PDF and recover what can be read.',
    action: 'Repair PDF', busy: 'Rebuilding your file', done: 'Your PDF is rebuilt',
    hint: 'The structure is rebuilt first. If that fails, each readable page is recovered as an image.',
    check: need(1, 'PDF'), next: ['compress-pdf', 'ocr-pdf', 'merge-pdf', 'pdf-to-pdfa'], words: 'fix corrupt broken recover', chain: true,
  },
  {
    id: 'ocr-pdf', name: 'OCR PDF', category: 'optimize', accept: 'pdf', glyph: 'ocr', workspace: 'files',
    blurb: 'Make scanned pages searchable and their text selectable.',
    action: 'Recognize text', busy: 'Reading your pages', done: 'Your PDF is searchable',
    hint: 'Reads English text. Expect a few seconds for each page. The first run loads about 7 MB of recognition data.',
    check: need(1, 'PDF'), next: ['pdf-to-word', 'summarize-pdf', 'compress-pdf', 'pdf-to-text'], words: 'recognise searchable text scan', chain: true,
  },
  {
    id: 'pdf-to-pdfa', name: 'PDF to PDF/A', category: 'optimize', accept: 'pdf', glyph: 'PDF/A', multiple: true, workspace: 'files',
    blurb: 'Prepare a PDF for long-term archiving.',
    action: 'Convert to PDF/A', busy: 'Preparing for archive', done: 'Your archive copy is ready',
    hint: 'Adds the archive metadata and colour profile. Files with fonts that were never embedded may still fail strict validation.',
    fields: [{ key: 'conformance', label: 'Conformance level', type: 'select', value: '2B', choices: [{ value: '1B', label: 'PDF/A-1b' }, { value: '2B', label: 'PDF/A-2b' }, { value: '3B', label: 'PDF/A-3b' }] }],
    check: need(1, 'PDF'), next: ['merge-pdf', 'compress-pdf', 'split-pdf'], words: 'archive iso', chain: true,
  },

  // To PDF
  {
    id: 'jpg-to-pdf', name: 'JPG to PDF', category: 'to-pdf', accept: 'image', glyph: 'JPG', multiple: true, workspace: 'files', rotatable: true,
    blurb: 'Turn JPG, PNG, WebP and other images into a PDF.',
    action: 'Convert to PDF', busy: 'Placing your images', done: 'Your images are now a PDF', hint: 'Drag the images into page order.',
    fields: imageSetup, check: need(1, 'image'), next: ['compress-pdf', 'ocr-pdf', 'merge-pdf', 'page-numbers'], words: 'png webp image photo picture', chain: true,
  },
  {
    id: 'word-to-pdf', name: 'Word to PDF', category: 'to-pdf', accept: 'word', glyph: 'W', multiple: true, workspace: 'files',
    blurb: 'Convert Word documents to PDF, with fonts and layout in place.',
    action: 'Convert to PDF', busy: 'Laying out your document', done: 'Your document is now a PDF',
    hint: 'Takes DOCX, DOC, ODT and RTF. Pages keep the size and margins set in the document.',
    check: need(1, 'document'), next: ['compress-pdf', 'merge-pdf', 'sign-pdf', 'protect-pdf'], words: 'docx doc odt rtf microsoft', chain: true,
  },
  {
    id: 'powerpoint-to-pdf', name: 'PowerPoint to PDF', category: 'to-pdf', accept: 'powerpoint', glyph: 'P', multiple: true, workspace: 'files',
    blurb: 'Turn slides into a PDF, one page per slide.',
    action: 'Convert to PDF', busy: 'Laying out your slides', done: 'Your slides are now a PDF',
    hint: 'Takes PPTX, PPT and ODP. Themes, tables and charts look as they do on the slide. Animations are left out.',
    check: need(1, 'presentation'), next: ['compress-pdf', 'merge-pdf', 'page-numbers', 'pdf-to-jpg'], words: 'pptx ppt odp slides deck', chain: true,
  },
  {
    id: 'excel-to-pdf', name: 'Excel to PDF', category: 'to-pdf', accept: 'excel', glyph: 'X', multiple: true, workspace: 'files',
    blurb: 'Turn spreadsheets into clean, printable pages.',
    action: 'Convert to PDF', busy: 'Laying out your sheets', done: 'Your sheets are now a PDF',
    hint: 'Takes XLSX, XLS, ODS and CSV. Colours, charts and page settings are kept, and narrow columns are widened so numbers show.',
    fields: [{ key: 'onePage', label: 'Fit each sheet on one page', type: 'toggle', value: false, help: 'Good for wide tables. The page grows to fit the sheet.' }],
    check: need(1, 'spreadsheet'), next: ['compress-pdf', 'merge-pdf', 'page-numbers', 'protect-pdf'], words: 'xlsx xls ods csv sheet table', chain: true,
  },
  {
    id: 'html-to-pdf', name: 'HTML to PDF', category: 'to-pdf', accept: 'html', glyph: 'HTML', multiple: true, workspace: 'files',
    blurb: 'Turn a saved web page into a PDF.',
    action: 'Convert to PDF', busy: 'Laying out your page', done: 'Your page is now a PDF',
    hint: 'Works with saved .html files. Pictures that the page loads from the internet are left out.',
    fields: pageSetup, check: need(1, 'HTML file'), next: ['compress-pdf', 'merge-pdf', 'page-numbers'], words: 'web page site url', chain: true,
  },

  // From PDF
  {
    id: 'pdf-to-jpg', name: 'PDF to JPG', category: 'from-pdf', accept: 'pdf', glyph: 'JPG', multiple: true, workspace: 'files',
    blurb: 'Save every page as a JPG, PNG or WebP image.',
    action: 'Convert to images', busy: 'Rendering pages', done: 'Your images are ready',
    fields: [
      { key: 'format', label: 'Format', type: 'segmented', value: 'jpeg', choices: [{ value: 'jpeg', label: 'JPG' }, { value: 'png', label: 'PNG' }, { value: 'webp', label: 'WebP' }] },
      { key: 'dpi', label: 'Resolution', type: 'segmented', value: '150', choices: [{ value: '96', label: 'Screen' }, { value: '150', label: 'Good' }, { value: '300', label: 'Print' }] },
    ],
    check: need(1, 'PDF'), next: ['jpg-to-pdf'], words: 'png webp image picture export', chain: true,
  },
  {
    id: 'pdf-to-word', name: 'PDF to Word', category: 'from-pdf', accept: 'pdf', glyph: 'W', multiple: true, workspace: 'files',
    blurb: 'Turn a PDF into a Word document you can edit.',
    action: 'Convert to Word', busy: 'Rebuilding paragraphs', done: 'Your Word file is ready',
    hint: 'Keeps fonts, sizes, colours, pictures and tables. Scanned pages are placed as images, so run OCR on them first to get text.',
    fields: [wordLayout], check: need(1, 'PDF'), next: ['word-to-pdf'], words: 'docx edit microsoft', chain: true,
  },
  {
    id: 'pdf-to-powerpoint', name: 'PDF to PowerPoint', category: 'from-pdf', accept: 'pdf', glyph: 'P', multiple: true, workspace: 'files',
    blurb: 'Turn each page into a slide you can edit.',
    action: 'Convert to PowerPoint', busy: 'Building slides', done: 'Your slides are ready',
    hint: 'Words become text boxes and pictures stay pictures, each where it was on the page. Scanned pages are placed as images.',
    check: need(1, 'PDF'), next: ['powerpoint-to-pdf'], words: 'pptx ppt odp slides deck', chain: true,
  },
  {
    id: 'pdf-to-excel', name: 'PDF to Excel', category: 'from-pdf', accept: 'pdf', glyph: 'X', multiple: true, workspace: 'files',
    blurb: 'Pull tables out of a PDF into spreadsheet rows.',
    action: 'Convert to Excel', busy: 'Finding rows and columns', done: 'Your spreadsheet is ready',
    hint: 'Columns are worked out from where text sits on the page, one sheet per page. Works best on simple tables.',
    check: need(1, 'PDF'), next: ['excel-to-pdf'], words: 'xlsx csv table data', chain: true,
  },
  {
    id: 'pdf-to-text', name: 'PDF to text', category: 'from-pdf', accept: 'pdf', glyph: 'TXT', multiple: true, workspace: 'files',
    blurb: 'Copy or save all the words in a PDF as plain text.',
    action: 'Get the text', busy: 'Reading your pages', done: 'Here is your text',
    check: need(1, 'PDF'), next: [], words: 'txt plain copy words', chain: true,
  },
  {
    id: 'pdf-to-markdown', name: 'PDF to Markdown', category: 'from-pdf', accept: 'pdf', glyph: 'MD', multiple: true, workspace: 'files',
    blurb: 'Get clean Markdown for notes, docs and AI tools.',
    action: 'Convert to Markdown', busy: 'Finding headings and tables', done: 'Your Markdown is ready',
    hint: 'Headings, lists, tables and web links are kept. Pictures are left out.',
    check: need(1, 'PDF'), next: [], words: 'md notes llm ai obsidian notion readme', chain: true,
  },

  // Edit
  {
    id: 'edit-pdf', name: 'Edit PDF', category: 'edit', accept: 'pdf', glyph: 'edit', workspace: 'stage',
    blurb: 'Add text, images, highlights, boxes and drawings.',
    action: 'Save changes', busy: 'Saving your changes', done: 'Your PDF is updated', hint: 'Choose something to add, then place it on the page.',
    check: needMarks('Add something to the page first'), next: ['compress-pdf', 'sign-pdf', 'protect-pdf', 'page-numbers'], words: 'annotate write draw highlight',
  },
  {
    id: 'pdf-forms', name: 'PDF forms', category: 'edit', accept: 'pdf', glyph: 'forms', workspace: 'forms',
    blurb: 'Fill in form fields and lock the answers if you want.',
    action: 'Save form', busy: 'Filling in your form', done: 'Your form is filled in', hint: 'Type straight into the fields on the page.',
    fields: [{ key: 'flatten', label: 'Lock answers', help: 'Turns fields into normal page content that cannot be edited as a form.', type: 'toggle', value: false }],
    next: ['sign-pdf', 'protect-pdf', 'compress-pdf'], words: 'fill fields fillable',
  },
  {
    id: 'rotate-pdf', name: 'Rotate PDF', category: 'edit', accept: 'pdf', glyph: 'rotate', multiple: true, workspace: 'files', rotatable: true,
    blurb: 'Turn sideways or upside-down files the right way up.',
    action: 'Rotate PDF', busy: 'Rotating', done: 'Your PDF is rotated', hint: 'Turn all files together here, or one at a time on its card.',
    fields: [{ key: 'angle', label: 'Turn all files', type: 'segmented', value: '90', choices: [{ value: '0', label: 'None' }, { value: '90', label: 'Right' }, { value: '180', label: 'Half' }, { value: '270', label: 'Left' }] }],
    check: (j) => need(1, 'PDF')(j) ?? (j.items.every((i) => (i.rotation + Number(j.options.angle)) % 360 === 0) ? 'Turn at least one file' : null),
    next: ['merge-pdf', 'organize-pdf', 'compress-pdf'], words: 'turn sideways flip', chain: true,
  },
  {
    id: 'page-numbers', name: 'Page numbers', category: 'edit', accept: 'pdf', glyph: 'numbers', multiple: true, workspace: 'files',
    blurb: 'Number your pages with the position and style you like.',
    action: 'Add page numbers', busy: 'Numbering pages', done: 'Your pages are numbered',
    fields: [
      { key: 'position', label: 'Position', type: 'position', value: 'bottom-center', rows: ['top', 'bottom'] },
      { key: 'format', label: 'Style', type: 'select', value: 'n', choices: [{ value: 'n', label: '1' }, { value: 'page', label: 'Page 1' }, { value: 'of', label: '1 of 9' }, { value: 'pageof', label: 'Page 1 of 9' }] },
      { key: 'first', label: 'First page to number', type: 'number', value: 1, min: 1, max: 5000 },
      { key: 'start', label: 'Start counting at', type: 'number', value: 1, min: 0, max: 99999 },
      { key: 'size', label: 'Text size', type: 'slider', value: 11, min: 7, max: 28, unit: 'pt' },
      { key: 'color', label: 'Colour', type: 'color', value: '#17211c' },
    ],
    check: need(1, 'PDF'), next: ['watermark-pdf', 'compress-pdf', 'protect-pdf', 'merge-pdf'], words: 'pagination number footer bates', chain: true,
  },
  {
    id: 'watermark-pdf', name: 'Watermark', category: 'edit', accept: 'pdf', glyph: 'watermark', multiple: true, workspace: 'files',
    blurb: 'Stamp text or a logo across every page.',
    action: 'Add watermark', busy: 'Stamping pages', done: 'Your watermark is in place',
    fields: [
      { key: 'kind', label: 'Stamp', type: 'segmented', value: 'text', choices: [{ value: 'text', label: 'Text' }, { value: 'image', label: 'Image' }] },
      { key: 'text', label: 'Text', type: 'text', value: 'DRAFT', when: (o) => o.kind === 'text' },
      { key: 'image', label: 'Image', type: 'image', value: '', when: (o) => o.kind === 'image' },
      { key: 'tile', label: 'Repeat across the page', type: 'toggle', value: false },
      { key: 'position', label: 'Position', type: 'position', value: 'middle-center', rows: ['top', 'middle', 'bottom'], when: (o) => !o.tile },
      { key: 'scale', label: 'Size', type: 'slider', value: 50, min: 10, max: 100, unit: '%' },
      { key: 'opacity', label: 'Opacity', type: 'slider', value: 25, min: 5, max: 100, step: 5, unit: '%' },
      { key: 'angle', label: 'Angle', type: 'slider', value: 45, min: -90, max: 90, step: 5, unit: '°' },
      { key: 'color', label: 'Colour', type: 'color', value: '#c2542d', when: (o) => o.kind === 'text' },
    ],
    check: (j) => need(1, 'PDF')(j) ?? (j.options.kind === 'image' ? (j.options.image ? null : 'Choose an image to stamp') : String(j.options.text).trim() ? null : 'Type the text to stamp'),
    next: ['protect-pdf', 'compress-pdf', 'page-numbers', 'merge-pdf'], words: 'stamp logo draft confidential', chain: true,
  },
  {
    id: 'crop-pdf', name: 'Crop PDF', category: 'edit', accept: 'pdf', glyph: 'crop', workspace: 'stage',
    blurb: 'Trim margins or focus on one part of the page.',
    action: 'Crop PDF', busy: 'Cropping', done: 'Your PDF is cropped',
    hint: 'Drag the frame. Cropping hides the area outside it but does not delete it. Use Redact to remove content for good.',
    fields: [{ key: 'scope', label: 'Apply to', type: 'segmented', value: 'all', choices: [{ value: 'all', label: 'All pages' }, { value: 'page', label: 'This page' }] }],
    next: ['compress-pdf', 'page-numbers', 'merge-pdf', 'pdf-to-jpg'], words: 'trim margins cut',
  },

  // Security
  {
    id: 'unlock-pdf', name: 'Unlock PDF', category: 'security', accept: 'pdf', glyph: 'unlock', multiple: true, workspace: 'files',
    blurb: 'Remove a password you know, so the file opens freely.',
    action: 'Unlock PDF', busy: 'Removing protection', done: 'Your PDF is unlocked', hint: 'Type each file\'s password on its card. ATA cannot open files without it.',
    check: need(1, 'PDF'), next: ['merge-pdf', 'edit-pdf', 'compress-pdf', 'split-pdf'], words: 'password decrypt open remove',
  },
  {
    id: 'protect-pdf', name: 'Protect PDF', category: 'security', accept: 'pdf', glyph: 'protect', multiple: true, workspace: 'files',
    blurb: 'Lock a PDF with a password and strong encryption.',
    action: 'Protect PDF', busy: 'Encrypting', done: 'Your PDF is protected', hint: 'Keep the password somewhere safe. It cannot be recovered from the file.',
    fields: [
      { key: 'password', label: 'Password', type: 'password', value: '' },
      { key: 'confirm', label: 'Repeat password', type: 'password', value: '' },
      { key: 'printing', label: 'Allow printing', type: 'toggle', value: true },
      { key: 'copying', label: 'Allow copying text', type: 'toggle', value: true },
    ],
    check: (j) => need(1, 'PDF')(j) ?? (!j.options.password ? 'Type a password' : j.options.password !== j.options.confirm ? 'The passwords do not match' : null),
    next: [], words: 'password encrypt lock secure',
  },
  {
    id: 'sign-pdf', name: 'Sign PDF', category: 'security', accept: 'pdf', glyph: 'sign', workspace: 'stage',
    blurb: 'Draw, type or upload your signature and place it.',
    action: 'Sign PDF', busy: 'Adding your signature', done: 'Your PDF is signed',
    hint: 'This places a picture of your signature. It is not a certificate-based digital signature.',
    check: needMarks('Place a signature first'), next: ['protect-pdf', 'compress-pdf', 'merge-pdf'], words: 'signature autograph esign initials',
  },
  {
    id: 'redact-pdf', name: 'Redact PDF', category: 'security', accept: 'pdf', glyph: 'redact', workspace: 'stage',
    blurb: 'Black out private details and delete what is underneath.',
    action: 'Redact PDF', busy: 'Removing marked content', done: 'Your PDF is redacted',
    hint: 'Draw a box over anything private. Marked pages are rebuilt as images, so nothing under a box can be recovered.',
    check: needMarks('Draw a box over something first'), next: ['compress-pdf', 'protect-pdf', 'ocr-pdf'], words: 'black out hide censor private',
  },
  {
    id: 'compare-pdf', name: 'Compare PDF', category: 'security', accept: 'pdf', glyph: 'compare', multiple: true, min: 2, workspace: 'compare',
    blurb: 'See what changed between two versions, side by side.',
    action: 'Save report', busy: 'Writing the report', done: 'Your comparison report is ready',
    check: need(2, 'PDFs'), next: [], words: 'diff versions changes difference',
  },

  // Insights
  {
    id: 'summarize-pdf', name: 'Summarize PDF', category: 'insights', accept: 'pdf', glyph: 'summary', workspace: 'files',
    blurb: 'Pull the most important sentences out of a long PDF.',
    action: 'Summarize', busy: 'Reading your document', done: 'Here are the key points',
    hint: 'Picks key sentences word for word, on your device. No AI service is involved.',
    fields: [{ key: 'length', label: 'Length', type: 'segmented', value: '7', choices: [{ value: '4', label: 'Short' }, { value: '7', label: 'Medium' }, { value: '12', label: 'Long' }] }],
    check: need(1, 'PDF'), next: ['pdf-to-text', 'pdf-to-word'], words: 'summary key points tldr ai',
  },
  {
    id: 'translate-pdf', name: 'Translate PDF', category: 'insights', accept: 'pdf', glyph: 'translate', workspace: 'files', preview: true,
    blurb: 'Read a PDF in another language. Preview of the interface.',
    action: 'Preview translation', busy: 'Simulating a translation', done: 'This is where the translation would be',
    hint: 'This tool is a preview. It needs a translation service, and none is connected.',
    fields: [{ key: 'to', label: 'Translate to', type: 'select', value: 'es', choices: [{ value: 'es', label: 'Spanish' }, { value: 'fr', label: 'French' }, { value: 'de', label: 'German' }, { value: 'hi', label: 'Hindi' }, { value: 'ja', label: 'Japanese' }, { value: 'pt', label: 'Portuguese' }] }],
    check: need(1, 'PDF'), next: ['summarize-pdf', 'pdf-to-text'], words: 'language spanish french',
  },
]

export const toolById = new Map(tools.map((t) => [t.id, t]))

export const defaultOptions = (tool: Tool): Options =>
  Object.fromEntries((tool.fields ?? []).map((f) => [f.key, f.type === 'ranges' ? [{ from: 1, to: 1 }] : f.value]))

const kinds: Record<Exclude<FileKind, 'image'>, string[]> = { pdf: ['pdf'], word: ['docx', 'doc', 'odt', 'rtf'], excel: ['xlsx', 'xls', 'xlsb', 'ods', 'csv', 'tsv'], powerpoint: ['pptx', 'ppt', 'odp'], html: ['html'] }
const kindById = new Map(Object.entries(kinds).flatMap(([kind, ids]) => ids.map((id) => [id, kind as FileKind] as const)))
for (const x of formats) if (x.group === 'image' && x.id !== 'emf') kindById.set(x.id, 'image')
const endings = (kind: FileKind) => [...kindById].filter(([, k]) => k === kind).flatMap(([id]) => formatById.get(id)!.ext.map((e) => `.${e}`)).join()

export const acceptAttr: Record<FileKind, string> = {
  pdf: 'application/pdf,.pdf',
  image: `image/*,${endings('image')}`,
  word: `${endings('word')},application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword`,
  excel: `${endings('excel')},application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv`,
  powerpoint: `${endings('powerpoint')},application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.ms-powerpoint`,
  html: '.html,.htm,text/html',
}

export const kindName: Record<FileKind, [one: string, many: string]> = {
  pdf: ['PDF', 'PDFs'],
  image: ['image', 'images'],
  word: ['Word file', 'Word files'],
  excel: ['Excel file', 'Excel files'],
  powerpoint: ['PowerPoint file', 'PowerPoint files'],
  html: ['HTML file', 'HTML files'],
}

export function kindOf(file: File): FileKind | null {
  const known = kindById.get(formatOfName(file.name) ?? '')
  if (known) return known
  if (file.type === 'application/pdf') return 'pdf'
  // A photo shared from a phone can arrive without a file ending.
  return !file.name.includes('.') && file.type.startsWith('image/') ? 'image' : null
}

/** Pairs of formats that a PDF tool covers, with its extra settings. */
export const toolFor = new Map([
  ['pdf>docx', 'pdf-to-word'], ['pdf>xlsx', 'pdf-to-excel'], ['pdf>pptx', 'pdf-to-powerpoint'], ['pdf>jpg', 'pdf-to-jpg'], ['pdf>txt', 'pdf-to-text'], ['pdf>md', 'pdf-to-markdown'], ['pdf>pdfa', 'pdf-to-pdfa'],
  ['docx>pdf', 'word-to-pdf'], ['xlsx>pdf', 'excel-to-pdf'], ['pptx>pdf', 'powerpoint-to-pdf'], ['jpg>pdf', 'jpg-to-pdf'], ['html>pdf', 'html-to-pdf'], ['paper>pdf', 'scan-to-pdf'],
])
