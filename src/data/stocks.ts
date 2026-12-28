import type { Tool } from './tools'

export const formatStock: Record<string, string> = {
  PDF: 'var(--pink)',
  Word: 'var(--sky)',
  Excel: 'var(--mint)',
  PowerPoint: 'var(--tangerine)',
  JPG: 'var(--canary)',
  Text: 'var(--lilac)',
  Markdown: 'var(--aqua)',
  HTML: 'var(--buff)',
  'PDF/A': 'var(--buff)',
  Paper: 'var(--aqua)',
}

const glyphStock: Record<string, string> = {
  W: 'var(--sky)',
  X: 'var(--mint)',
  P: 'var(--tangerine)',
  JPG: 'var(--canary)',
  TXT: 'var(--lilac)',
  MD: 'var(--aqua)',
  HTML: 'var(--buff)',
  'PDF/A': 'var(--buff)',
}

const categoryStock: Record<Tool['category'], string> = {
  organize: 'var(--pink)',
  optimize: 'var(--mint)',
  'to-pdf': 'var(--sky)',
  'from-pdf': 'var(--sky)',
  edit: 'var(--lilac)',
  security: 'var(--aqua)',
  insights: 'var(--canary)',
}

/** The paper colour that identifies a tool everywhere in the app. */
export const stockOf = (tool: Tool) => glyphStock[tool.glyph] ?? categoryStock[tool.category]
