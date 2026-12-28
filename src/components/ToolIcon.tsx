import type { ReactNode } from 'react'
import type { Tool } from '../data/tools'

/** A sheet with a folded corner. Fill follows --sheet so cards can invert it on hover. */
function Sheet({ x = 12, y = 6, w = 32, h = 42, f = 9, fill = 'var(--sheet)', dash }: { x?: number; y?: number; w?: number; h?: number; f?: number; fill?: string; dash?: string }) {
  return (
    <>
      <path d={`M${x} ${y}h${w - f}l${f} ${f}v${h - f}h${-w}z`} fill={fill} strokeDasharray={dash} />
      <path d={`M${x + w - f} ${y}v${f}h${f}`} fill="none" />
    </>
  )
}
const Lines = ({ x = 18, y, w = [20, 20, 13], gap = 6 }: { x?: number; y: number; w?: number[]; gap?: number }) => (
  <path d={w.map((n, i) => `M${x} ${y + i * gap}h${n}`).join('')} />
)
const Pen = ({ children }: { children: ReactNode }) => <g stroke="var(--pen)" strokeWidth="2.6">{children}</g>

const art: Record<string, ReactNode> = {
  merge: (
    <>
      <g className="mv-r"><Sheet x={6} y={6} w={24} h={32} f={8} /></g>
      <g className="mv-l"><Sheet x={26} y={18} w={24} h={32} f={8} /></g>
      <Pen><path d="M38 28v12M32 34h12" /></Pen>
    </>
  ),
  split: (
    <>
      <g className="mv-l"><path d="M8 8h16v40H8z" fill="var(--sheet)" /></g>
      <g className="mv-r"><path d="M32 8h9l7 7v33H32z" fill="var(--sheet)" /><path d="M41 8v7h7" fill="none" /></g>
      <Pen><path d="M28 5v5M28 16v5M28 27v5M28 38v5M28 49v3" /></Pen>
    </>
  ),
  remove: (
    <>
      <Sheet x={8} y={6} />
      <Lines x={14} y={22} w={[20, 14]} />
      <g className="mv-d"><circle cx="40" cy="42" r="9" fill="#fff" /><Pen><path d="M36 38l8 8M44 38l-8 8" /></Pen></g>
    </>
  ),
  extract: (
    <>
      <path d="M8 26v24h40V26" fill="var(--sheet)" />
      <g className="mv-u"><Sheet x={16} y={6} w={24} h={30} f={8} fill="#fff" /><Pen><path d="M28 31V19M23 24l5-5 5 5" /></Pen></g>
      <path d="M8 38h40v12H8z" fill="var(--sheet)" />
    </>
  ),
  organize: (
    <>
      <path d="M7 7h17v19H7zM7 31h17v19H7zM32 31h17v19H32z" fill="var(--sheet)" />
      <g className="mv-rot"><path d="M32 8l16-3 3.4 18.5-16 3z" fill="#fff" stroke="var(--pen)" strokeWidth="2.6" /></g>
    </>
  ),
  scan: (
    <>
      <Sheet x={14} y={9} w={28} h={38} />
      <path d="M5 14V5h9M42 5h9v9M51 42v9h-9M14 51H5v-9" fill="none" />
      <g className="mv-d"><Pen><path d="M8 28h40" /></Pen></g>
    </>
  ),
  compress: (
    <>
      <Sheet x={11} y={6} w={34} h={44} />
      <Pen>
        <g className="mv-d"><path d="M28 11v11M23 17l5 5 5-5" /></g>
        <path d="M18 28h20" />
        <g className="mv-u"><path d="M28 45V34M23 39l5-5 5 5" /></g>
      </Pen>
    </>
  ),
  repair: (
    <>
      <Sheet />
      <path d="M20 6l5 9-6 7 7 8-4 7 3 11" fill="none" />
      <g className="mv-rot"><rect x="19" y="24" width="24" height="11" rx="5.5" transform="rotate(-24 31 29.5)" fill="#fff" stroke="var(--pen)" strokeWidth="2.6" /></g>
    </>
  ),
  ocr: (
    <>
      <Sheet x={9} y={5} w={30} h={40} />
      <Lines x={15} y={19} w={[16, 10]} />
      <g className="mv-l"><circle cx="37" cy="37" r="11" fill="#fff" /><path d="M45 45l6 6" strokeWidth="3" /><Pen><path d="M33 42l4-10 4 10M34.5 38.6h5" /></Pen></g>
    </>
  ),
  edit: (
    <>
      <Sheet x={8} y={6} w={32} h={44} />
      <Lines x={14} y={22} w={[16, 10]} />
      <g className="mv-d"><path d="M46 20l6 6-19 19-8 2 2-8z" fill="#fff" stroke="var(--pen)" strokeWidth="2.6" /></g>
    </>
  ),
  forms: (
    <>
      <Sheet />
      <path d="M18 22h7v7h-7zM18 35h7v7h-7z" fill="#fff" />
      <path d="M30 26h9M30 39h9" />
      <Pen><path className="mv-u" d="M19 24.5l3 3 6-7" /></Pen>
    </>
  ),
  rotate: (
    <>
      <g className="mv-rot"><g transform="rotate(14 28 30)"><Sheet x={16} y={14} w={25} h={33} f={8} /></g></g>
      <Pen><path d="M8 24A21 21 0 0 1 36 6M31 2l6 4-5 6" fill="none" /></Pen>
    </>
  ),
  numbers: (
    <>
      <Sheet />
      <Lines y={19} w={[12, 20]} />
      <g className="mv-u"><rect x="19" y="33" width="18" height="12" rx="6" fill="#fff" /><Pen><path d="M24 37l2-1v6M30 36.5c3-1 4 1.500 2 3l-2.500 2.500h4" strokeWidth="2" fill="none" /></Pen></g>
    </>
  ),
  watermark: (
    <>
      <Sheet x={9} y={14} w={38} h={36} />
      <Lines x={16} y={43} w={[24]} />
      <g className="mv-d"><path d="M22 34h16v-5h-5V19a5 5 0 1 0-6 0v10h-5z" fill="#fff" stroke="var(--pen)" strokeWidth="2.6" /></g>
    </>
  ),
  crop: (
    <>
      <path d="M15 15h26v26H15z" fill="var(--sheet)" stroke="none" />
      <Pen><path d="M15 5v36h36M5 15h36v36" fill="none" /></Pen>
    </>
  ),
  unlock: (
    <>
      <Sheet x={8} y={6} />
      <Lines x={14} y={20} w={[12]} />
      <g className="mv-u"><path d="M30 34v-5a6 6 0 0 1 11.500-2.500" fill="none" stroke="var(--pen)" strokeWidth="2.6" /></g>
      <rect x="26" y="34" width="22" height="16" rx="3" fill="#fff" />
      <path d="M37 40v4" />
    </>
  ),
  protect: (
    <>
      <Sheet x={8} y={6} />
      <Lines x={14} y={20} w={[12]} />
      <g className="mv-d"><path d="M31 34v-5a6 6 0 0 1 12 0v5" fill="none" stroke="var(--pen)" strokeWidth="2.6" /></g>
      <rect x="26" y="34" width="22" height="16" rx="3" fill="#fff" />
      <path d="M37 40v4" />
    </>
  ),
  sign: (
    <>
      <Sheet />
      <Lines y={19} w={[12]} />
      <path d="M18 42h20" />
      <Pen><path className="mv-r" d="M18 36c4-10 7-11 7-5s-4 6 0 2 5-6 5-2 3 3 7-1" fill="none" /></Pen>
    </>
  ),
  redact: (
    <>
      <Sheet />
      <Lines y={20} w={[13]} />
      <path className="mv-r" d="M18 27h20M18 39h14" stroke="var(--ink)" strokeWidth="6" strokeLinecap="butt" />
      <Lines y={33} w={[20]} />
    </>
  ),
  compare: (
    <>
      <g className="mv-l"><Sheet x={4} y={10} w={22} h={34} f={7} /><path d="M9 24h12M9 30h12M9 36h7" /></g>
      <g className="mv-r"><Sheet x={30} y={10} w={22} h={34} f={7} fill="#fff" /><path d="M35 24h12M35 36h7" /><Pen><path d="M35 30h12" /></Pen></g>
    </>
  ),
  summary: (
    <>
      <Sheet />
      <path d="M18 19h12M18 31h20M18 43h13" />
      <g className="mv-r"><path d="M18 25h20M18 37h15" stroke="var(--pen)" strokeWidth="4.5" /></g>
    </>
  ),
  translate: (
    <>
      <g className="mv-l"><Sheet x={5} y={5} w={26} h={33} f={8} /><path d="M11.500 28l5-13 5 13M13.300 24h6.500" /></g>
      <g className="mv-r"><Sheet x={26} y={19} w={25} h={32} f={8} fill="#fff" /><Pen><path d="M31 33h15M38.500 29.500V33M34.500 33c1 5 5 8.500 10 10.500M43 33c-1 5-5 8.500-10 10.500" fill="none" strokeWidth="2.200" /></Pen></g>
    </>
  ),
}

export function ToolIcon({ tool, size = 56 }: { tool: Tool; size?: number }) {
  const drawn = art[tool.glyph]
  const fromPdf = tool.category === 'from-pdf' || tool.id === 'pdf-to-pdfa'
  return (
    <svg className="tool-icon" width={size} height={size} viewBox="0 0 56 56" fill="none" stroke="var(--ink)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      {drawn ?? (
        <>
          <g className="mv-l">
            <Sheet x={fromPdf ? 4 : 26} y={fromPdf ? 5 : 5} w={26} h={33} f={8} fill="var(--pink)" />
            <text x={fromPdf ? 9 : 31} y={24} fontSize="8.500">PDF</text>
          </g>
          <g className="mv-r">
            <Sheet x={fromPdf ? 20 : 4} y={18} w={32} h={33} f={9} />
            <text x={fromPdf ? 36 : 20} y={tool.glyph.length === 1 ? 45 : 42} textAnchor="middle" fontSize={tool.glyph.length === 1 ? 20 : tool.glyph.length <= 3 ? 13 : 9.5}>
              {tool.glyph}
            </text>
          </g>
        </>
      )}
    </svg>
  )
}
