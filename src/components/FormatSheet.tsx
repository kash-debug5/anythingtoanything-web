import type { ReactNode } from 'react'

/* One shopping list, drawn as each format would show it. Rows share the same
   positions in every format, so a word stays aligned across the seam. */
const rows: [string, number][] = [['Lemons', 12], ['Bread', 3], ['Cherries', 40], ['Ice', 2]]
const y = (i: number) => 158 + i * 44

const plain = (className: string, extra?: ReactNode) => (
  <g className={className}>
    <text x="32" y="92" className="fs-title">Picnic list</text>
    {rows.map(([name, n], i) => (
      <g key={name}>
        <text x="32" y={y(i)}>{name}</text>
        <text x="268" y={y(i)} textAnchor="end">{n}</text>
      </g>
    ))}
    <text x="32" y="346">Total</text>
    <text x="268" y="346" textAnchor="end">57</text>
    {extra}
  </g>
)

const rules = (
  <path d={`M32 114h236${rows.map((_, i) => `M32 ${y(i) + 14}h236`).join('')}`} stroke="var(--ink)" strokeWidth="1" opacity=".35" />
)

const faces: Record<string, ReactNode> = {
  PDF: plain('fs-pdf', <>{rules}<path d="M32 318h236" stroke="var(--ink)" strokeWidth="3" /></>),
  'PDF/A': plain('fs-pdf', <>{rules}<g transform="rotate(-12 206 60)"><circle cx="212" cy="66" r="32" fill="none" stroke="var(--pen)" strokeWidth="3" /><text x="212" y="73" textAnchor="middle" className="fs-stamp">A</text></g></>),
  Word: plain(
    'fs-word',
    <>
      <path d="M262 60v38" stroke="var(--pen)" strokeWidth="3" className="fs-caret" />
      <path d={`M32 ${y(1) + 7}q4 -5 8 0t8 0 8 0 8 0 8 0 8 0`} fill="none" stroke="#e0303b" strokeWidth="2" />
      <path d="M0 24h300" stroke="var(--ink)" opacity=".25" />
      <path d="M32 18v6M91 14v10M150 18v6M209 14v10M268 18v6" stroke="var(--ink)" opacity=".5" />
    </>,
  ),
  Excel: plain(
    'fs-excel',
    <>
      <path d={`M0 114h300M0 328h300M0 ${y(0) + 14}h300M0 ${y(1) + 14}h300M0 ${y(2) + 14}h300M0 358h300M22 0v390M176 0v390M284 0v390M0 40h300`} stroke="var(--ink)" strokeWidth="1" opacity=".4" />
      <path d="M176 328h108v30H176z" fill="none" stroke="var(--pen)" strokeWidth="3" />
    </>,
  ),
  PowerPoint: plain('fs-ppt', <><path d="M0 0h300v114H0z" fill="var(--ink)" /><text x="32" y="92" className="fs-title" style={{ fill: '#fff' }}>Picnic list</text>{rows.map((_, i) => <circle key={i} cx="22" cy={y(i) - 7} r="4" fill="var(--pen)" />)}</>),
  Text: plain('fs-text'),
  Markdown: plain('fs-md', <g className="fs-marks"><text x="8" y="92">#</text><text x="32" y="122">---</text><text x="268" y="122" textAnchor="end">--:</text>{[122, ...rows.map((_, i) => y(i)), 346].map((at) => <g key={at}><text x="12" y={at}>|</text><text x="196" y={at}>|</text><text x="276" y={at}>|</text></g>)}</g>),
  HTML: plain('fs-html', <path d="M0 0h300v34H0z" fill="var(--ink)" opacity=".12" />),
  Paper: plain('fs-paper', <path d={`M0 ${y(0) + 12}h300M0 ${y(1) + 12}h300M0 ${y(2) + 12}h300M0 ${y(3) + 12}h300M0 356h300M0 112h300`} stroke="var(--pen)" opacity=".35" />),
  JPG: (
    <g>
      <path d="M0 0h300v390H0z" fill="#9fd0ff" />
      <circle cx="216" cy="88" r="40" fill="#ffdb57" />
      <path d="M0 214q80-74 170-30t130-20v226H0z" fill="#5fc18c" />
      <path d="M0 268q120-60 300 10v112H0z" fill="#3fa873" />
      <g transform="translate(46 254) skewX(-14)">
        <path d="M30 0h190v96H30z" fill="#fff" />
        <path d="M30 0h38v96H30zM106 0h38v96h-38zM182 0h38v96h-38zM30 0h190v24H30zM30 48h190v24H30z" fill="#ef4a5f" opacity=".62" />
      </g>
      <ellipse cx="122" cy="286" rx="19" ry="14" fill="#ffdb57" stroke="#15173a" strokeWidth="2" />
      <ellipse cx="156" cy="298" rx="19" ry="14" fill="#ffdb57" stroke="#15173a" strokeWidth="2" />
      <path d="M192 250q14 14 4 34M192 250q-2 20-14 28" fill="none" stroke="#15173a" strokeWidth="2.500" />
      <circle cx="196" cy="294" r="11" fill="#c81e3a" stroke="#15173a" strokeWidth="2" />
      <circle cx="176" cy="288" r="11" fill="#c81e3a" stroke="#15173a" strokeWidth="2" />
    </g>
  ),
}

export function FormatSheet({ format, side }: { format: string; side: 'from' | 'to' }) {
  return (
    <svg className={`fs fs-${side}`} viewBox="0 0 300 390">
      <defs>
        <clipPath id={`cut-${side}`}>
          <path d="M0 0h256l44 44v346H0z" />
        </clipPath>
      </defs>
      <g clipPath={`url(#cut-${side})`}>
        <path d="M0 0h300v390H0z" fill="#fff" />
        {faces[format]}
      </g>
      <path d="M256 0v44h44z" fill="#d3d6e6" />
    </svg>
  )
}
