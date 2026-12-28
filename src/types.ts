export type FileKind = 'pdf' | 'image' | 'word' | 'excel' | 'powerpoint' | 'html'

export interface Item {
  id: string
  file: File
  name: string
  kind: FileKind
  rotation: number
  state: 'loading' | 'ready' | 'locked' | 'broken'
  pageCount: number
  password?: string
}

/** One page in the Organize workspace. `itemId` is null for an added blank page. */
export interface PageRef {
  id: string
  itemId: string | null
  index: number
  rotation: number
}

/** Something placed on a page. Position and size are fractions of the page as displayed. */
export interface Mark {
  id: string
  page: number
  kind: 'text' | 'image' | 'highlight' | 'box' | 'ink' | 'redact'
  x: number
  y: number
  w: number
  h: number
  text?: string
  size?: number
  color?: string
  bold?: boolean
  src?: string
  points?: [number, number][]
}

export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

export interface Range {
  from: number
  to: number
}

export type OptionValue = string | number | boolean | Range[]
export type Options = Record<string, OptionValue>

export interface Job {
  items: Item[]
  options: Options
  pages: PageRef[]
  marks: Mark[]
  crop: Rect
  cropPage: number
  fields: Record<string, string | boolean>
}

export interface Output {
  name: string
  blob: Blob
}

export interface Result {
  outputs: Output[]
  /** Plain statement of anything the person should know about this result. */
  note?: string
  /** Text shown on the result screen, with a copy button. */
  text?: string
  /** Input size, when the point of the tool is a smaller file. */
  before?: number
}

export type Progress = (fraction: number, label?: string) => void
export type Engine = (job: Job, progress: Progress) => Promise<Result>
