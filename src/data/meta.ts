import { formats, pairOf } from './formats'
import { guides } from './guides'
import { convertGuide, pairPage } from './pairs'
import { toolById, tools } from './tools'

export interface Meta {
  title: string
  description: string
  /** Kept out of search engines: personal pages, and tools that make no real result. */
  hidden?: boolean
}

const site = 'ATA: Anything to Anything'

const fixed: Record<string, Meta> = {
  home: { title: `${site}. Free file converter and PDF tools`, description: 'Convert pictures, documents, video, music, books and data between more than 100 formats, and merge, edit or sign PDFs. Free, with no upload: files stay on your device.' },
  convert: { title: 'Convert any file: free, in your browser | ATA', description: `HEIC to JPG, MP4 to MP3, PDF to Word, EPUB to PDF and many more. ${formats.length} kinds of file, best quality, no account and no upload.` },
  workflows: { title: 'Workflows: run several PDF tools at once | ATA', description: 'Chain PDF tools such as merge, page numbers and compress into one workflow, then drop files on it whenever you need it.' },
  help: { title: 'Questions and answers | ATA', description: 'Where your files go, size limits, using ATA offline, and why converted files can look different.' },
  security: { title: 'How your files are handled | ATA', description: 'ATA opens, changes and saves your files inside your own browser tab. See what is kept, what is not, and how to check it yourself.' },
  about: { title: 'About ATA: Anything to Anything', description: 'ATA converts nearly any kind of file into another in your browser, and has small tools for joining, splitting, marking up and signing PDFs.' },
  pricing: { title: 'Pricing: free | ATA', description: 'Every tool in ATA is free. There are no paid plans, no trial, no account and no watermark on your files.' },
  privacy: { title: 'Privacy | ATA', description: 'Your files stay on your device. See what your browser remembers, how to delete it, and what the web host can see.' },
  terms: { title: 'Terms | ATA', description: 'What you can expect from ATA, and what to check before you rely on a file it made.' },
  me: { title: 'My ATA', description: 'Your name, workflows and recent jobs, kept in this browser only.', hidden: true },
}

export const pageRoutes = [...Object.keys(fixed), ...tools.map((t) => t.id), ...pairOf.keys()]

export function metaFor(route: string): Meta {
  const tool = toolById.get(route)
  if (tool?.preview) return { title: `${tool.name} (preview) | ATA`, description: `${tool.blurb} ${tool.hint ?? ''}`.trim(), hidden: true }
  if (tool) return { title: `${tool.name}: free, in your browser | ATA`, description: `${tool.blurb} Free, with no account and no upload. Your file stays on your device.` }
  const pair = pairOf.get(route)
  if (pair) {
    const { name, blurb } = pairPage(...pair)
    return { title: `${name} converter: free, no upload | ATA`, description: `${blurb.split('. ')[0]}. Free, with no account and no upload. Your files stay on your device.` }
  }
  if (route.startsWith('run-')) return { title: 'Run a workflow | ATA', description: fixed.workflows.description, hidden: true }
  return fixed[route] ?? { title: 'Page not found | ATA', description: 'This page does not exist.', hidden: true }
}

/** Facts about the page for search engines, matching what the page itself says. */
export function factsFor(route: string, url: string) {
  const tool = toolById.get(route)
  const pair = pairOf.get(route)
  if (!['home', 'convert'].includes(route) && !tool && !pair) return null
  const app = {
    '@type': 'WebApplication',
    name: tool ? `ATA ${tool.name}` : pair ? `ATA ${pairPage(...pair).name}` : route === 'convert' ? 'ATA Convert' : site,
    url,
    description: metaFor(route).description,
    applicationCategory: 'UtilitiesApplication',
    operatingSystem: 'Any',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
  }
  const asked = tool ? guides[tool.id]?.questions : pair ? pairPage(...pair).questions : route === 'convert' ? convertGuide.questions : null
  return {
    '@context': 'https://schema.org',
    '@graph': [app, ...(asked ? [{ '@type': 'FAQPage', mainEntity: asked.map(([name, text]) => ({ '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text } })) }] : [])],
  }
}
