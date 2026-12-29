import { useId, type ReactNode } from 'react'
import { formatById, nameOf, type Group } from '../data/formats'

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
  pdf: plain('fs-pdf', <>{rules}<path d="M32 318h236" stroke="var(--ink)" strokeWidth="3" /></>),
  pdfa: plain('fs-pdf', <>{rules}<g transform="rotate(-12 206 60)"><circle cx="212" cy="66" r="32" fill="none" stroke="var(--pen)" strokeWidth="3" /><text x="212" y="73" textAnchor="middle" className="fs-stamp">A</text></g></>),
  docx: plain(
    'fs-word',
    <>
      <path d="M262 60v38" stroke="var(--pen)" strokeWidth="3" className="fs-caret" />
      <path d={`M32 ${y(1) + 7}q4 -5 8 0t8 0 8 0 8 0 8 0 8 0`} fill="none" stroke="#e0303b" strokeWidth="2" />
      <path d="M0 24h300" stroke="var(--ink)" opacity=".25" />
      <path d="M32 18v6M91 14v10M150 18v6M209 14v10M268 18v6" stroke="var(--ink)" opacity=".5" />
    </>,
  ),
  xlsx: plain(
    'fs-excel',
    <>
      <path d={`M0 114h300M0 328h300M0 ${y(0) + 14}h300M0 ${y(1) + 14}h300M0 ${y(2) + 14}h300M0 358h300M22 0v390M176 0v390M284 0v390M0 40h300`} stroke="var(--ink)" strokeWidth="1" opacity=".4" />
      <path d="M176 328h108v30H176z" fill="none" stroke="var(--pen)" strokeWidth="3" />
    </>,
  ),
  pptx: plain('fs-ppt', <><path d="M0 0h300v114H0z" fill="var(--ink)" /><text x="32" y="92" className="fs-title" style={{ fill: '#fff' }}>Picnic list</text>{rows.map((_, i) => <circle key={i} cx="22" cy={y(i) - 7} r="4" fill="var(--pen)" />)}</>),
  txt: plain('fs-text'),
  md: plain('fs-md', <g className="fs-marks"><text x="8" y="92">#</text><text x="32" y="122">---</text><text x="268" y="122" textAnchor="end">--:</text>{[122, ...rows.map((_, i) => y(i)), 346].map((at) => <g key={at}><text x="12" y={at}>|</text><text x="196" y={at}>|</text><text x="276" y={at}>|</text></g>)}</g>),
  html: plain('fs-html', <path d="M0 0h300v34H0z" fill="var(--ink)" opacity=".12" />),
  paper: plain('fs-paper', <path d={`M0 ${y(0) + 12}h300M0 ${y(1) + 12}h300M0 ${y(2) + 12}h300M0 ${y(3) + 12}h300M0 356h300M0 112h300`} stroke="var(--pen)" opacity=".35" />),
}

/* The same picnic as a picture. */
const sky = <><path d="M0 0h300v390H0z" fill="#9fd0ff" /><circle cx="216" cy="88" r="40" fill="#ffdb57" /></>
const ground = <><path d="M0 214q80-74 170-30t130-20v226H0z" fill="#5fc18c" /><path d="M0 268q120-60 300 10v112H0z" fill="#3fa873" /></>
const food = (
  <>
    <g transform="translate(46 254) skewX(-14)">
      <path d="M30 0h190v96H30z" fill="#fff" />
      <path d="M30 0h38v96H30zM106 0h38v96h-38zM182 0h38v96h-38zM30 0h190v24H30zM30 48h190v24H30z" fill="#ef4a5f" opacity=".62" />
    </g>
    <ellipse cx="122" cy="286" rx="19" ry="14" fill="#ffdb57" stroke="#15173a" strokeWidth="2" />
    <ellipse cx="156" cy="298" rx="19" ry="14" fill="#ffdb57" stroke="#15173a" strokeWidth="2" />
    <path d="M192 250q14 14 4 34M192 250q-2 20-14 28" fill="none" stroke="#15173a" strokeWidth="2.500" />
    <circle cx="196" cy="294" r="11" fill="#c81e3a" stroke="#15173a" strokeWidth="2" />
    <circle cx="176" cy="288" r="11" fill="#c81e3a" stroke="#15173a" strokeWidth="2" />
  </>
)
const picture = <g>{sky}{ground}{food}</g>
const squares = (nodes: [number, number][], r = 4) => nodes.map(([x, at]) => <path key={`${x}${at}`} d={`M${x - r} ${at - r}h${r * 2}v${r * 2}h${-r * 2}z`} fill="#fff" stroke="var(--pen)" strokeWidth="2" />)
const lemon = (x: number, at: number, k: number) => <g transform={`translate(${x} ${at}) scale(${k})`}><path d="M8 32q8-22 26-22 6-6 10 0 14 8 12 24-6 22-28 22-6 6-10-1Q6 50 8 32z" fill="#ffdb57" stroke="#15173a" strokeWidth="3" /><path d="M36 11q4-12 18-9-3 12-18 9z" fill="#3fa873" stroke="#15173a" strokeWidth="3" /></g>

const pictures: Record<string, ReactNode> = {
  png: <g><path d="M0 0h300v390H0z" fill="#fff" /><path d={Array.from({ length: 70 }, (_, i) => (i % 2 ? '' : `M${(i % 10) * 30 + (Math.floor(i / 10) % 2) * 30} ${Math.floor(i / 10) * 30}h30v30h-30z`)).join('')} fill="#dfe2ee" />{ground}{food}</g>,
  gif: <g>{sky}<circle cx="110" cy="150" r="40" fill="#ffdb57" opacity=".35" /><circle cx="160" cy="108" r="40" fill="#ffdb57" opacity=".6" />{ground}{food}</g>,
  svg: (
    <g fill="none" stroke="var(--pen)" strokeWidth="2">
      <circle cx="216" cy="88" r="40" /><path d="M0 214q80-74 170-30t130-20M0 268q120-60 300 10M69 254h190l-24 96H45z" /><ellipse cx="122" cy="286" rx="19" ry="14" /><ellipse cx="156" cy="298" rx="19" ry="14" /><circle cx="196" cy="294" r="11" /><path d="M192 250q14 14 4 34" />
      {squares([[216, 48], [256, 88], [216, 128], [176, 88], [170, 184], [69, 254], [259, 254], [235, 350], [45, 350]])}
    </g>
  ),
  raw: <g>{picture}<path d="M0 0h300v390H0z" fill="#23303a" opacity=".45" /><path d="M96 170v-22h22M204 170v-22h-22M96 226v22h22M204 226v22h-22" fill="none" stroke="#fff" strokeWidth="3" /></g>,
  ico: <g>{lemon(60, 60, 2.6)}{lemon(48, 262, 1.4)}{lemon(156, 290, 0.9)}{lemon(228, 306, 0.55)}</g>,
}
pictures.icns = pictures.ico
pictures.apng = pictures.gif

/** The ending on a paper label, so two pictures side by side can be told apart. */
const label = (name: string, side: 'from' | 'to', inset = 20) => {
  const w = name.length * 15 + 26
  const x = side === 'from' ? inset : 300 - inset - w
  return (
    <g>
      <path d={`M${x} 336h${w}v36h${-w}z`} fill="#fff" />
      <text x={x + w / 2} y="361" textAnchor="middle" className="fs-label">{name}</text>
    </g>
  )
}

const mono = (lines: string[], className = 'fs-text') => <g className={className}>{lines.map((t, i) => <text key={i} x="24" y={70 + i * 40} style={{ whiteSpace: 'pre' }}>{t}</text>)}</g>
const word = (n: string) => n.toLowerCase()
const code: Record<string, string[]> = {
  json: ['{', ...rows.map(([n, k], i) => `  "${word(n)}": ${k}${i < 3 ? ',' : ''}`), '}'],
  jsonl: rows.map(([n, k]) => `{"${word(n)}": ${k}}`),
  yaml: ['picnic:', ...rows.map(([n, k]) => `  ${word(n)}: ${k}`)],
  toml: ['[picnic]', ...rows.map(([n, k]) => `${word(n)} = ${k}`)],
  xml: ['<picnic>', ...rows.map(([n, k]) => ` <${word(n)}>${k}</>`), '</picnic>'],
  csv: ['Item,Number', ...rows.map(([n, k]) => `${n},${k}`)],
  tsv: ['Item     Number', ...rows.map(([n, k]) => `${n.padEnd(9)}${k}`)],
  py: ['picnic = {', ...rows.map(([n, k]) => `  "${word(n)}": ${k},`), '}'],
}
const route = <g fill="none"><path d="M0 0h300v390H0z" fill="#e4f0dc" /><path d="M-10 120q90 40 160-10t160 10M60-10q-10 200 60 410" stroke="#fff" strokeWidth="16" /><path d="M200 230q50-20 110 10v90q-80 20-110-30z" fill="#9fd0ff" /><path d="M52 330C120 300 40 190 130 170s60-90 110-104" stroke="var(--pen)" strokeWidth="6" strokeDasharray="2 13" strokeLinecap="round" /><circle cx="52" cy="330" r="10" fill="#fff" stroke="var(--pen)" strokeWidth="5" /><path d="M240 66q-26-30-26-44a26 26 0 0 1 52 0q0 14-26 44z" fill="#ef4a5f" stroke="#15173a" strokeWidth="2" /></g>

const byGroup: Record<Group, (id: string, side: 'from' | 'to') => ReactNode> = {
  pdf: () => faces.pdf,
  document: (id) => (code[id] ? mono(code[id]) : faces.docx),
  slides: () => faces.pptx,
  sheet: (id) => (code[id] ? mono(code[id]) : faces.xlsx),
  data: (id) => (code[id] ? mono(code[id]) : route),
  image: (id, side) => <>{pictures[id] ?? picture}{label(nameOf(id).length > 9 ? id.toUpperCase() : nameOf(id), side)}</>,
  video: (id, side) => (
    <g>
      {picture}
      <path d="M0 0h34v390H0zM266 0h34v390h-34z" fill="#15173a" />
      <path d={Array.from({ length: 13 }, (_, i) => `M9 ${10 + i * 30}h16v16H9zM275 ${10 + i * 30}h16v16h-16z`).join('')} fill="#fff" />
      <circle cx="150" cy="178" r="42" fill="#fff" /><path d="M136 154l42 24-42 24z" fill="var(--pen)" />
      {label(id.toUpperCase(), side, 44)}
    </g>
  ),
  audio: (id) => (
    <g className="fs-pdf">
      <text x="32" y="92" className="fs-title">Picnic song</text>
      {Array.from({ length: 24 }, (_, i) => {
        const h = 14 + Math.abs(Math.sin(i * 0.9) * Math.cos(i * 0.37 + 0.6)) * 150
        return <path key={i} d={`M${34 + i * 10} ${216 - h / 2}v${h}`} stroke={i < 12 ? 'var(--pen)' : 'var(--ink)'} strokeWidth="6" strokeLinecap="round" />
      })}
      <text x="32" y="346">{id.toUpperCase()}</text>
      <text x="268" y="346" textAnchor="end">2:57</text>
    </g>
  ),
  ebook: (id) =>
    id === 'cbz' ? (
      <g stroke="#15173a" strokeWidth="4"><path d="M18 18h150v160H18z" fill="#9fd0ff" /><path d="M182 18h100v160H182z" fill="#ffdb57" /><path d="M18 192h264v180H18z" fill="#5fc18c" /><g stroke="none">{lemon(56, 66, 1.3)}{lemon(196, 60, 1.1)}{lemon(60, 230, 1.7)}{lemon(170, 250, 1.4)}</g><path d="M120 36h38v26h-22l-10 10v-10h-6z" fill="#fff" strokeWidth="2.500" /></g>
    ) : (
      <g className="fs-word"><text x="150" y="76" textAnchor="middle" style={{ fontSize: 16 }}>CHAPTER 1</text><text x="150" y="118" textAnchor="middle" className="fs-title" style={{ fontSize: 34 }}>The picnic</text>{['We packed twelve lemons,', 'three loaves of bread and', 'forty cherries. The ice, all', 'two bags of it, went in last', 'and was gone by noon.'].map((t, i) => <text key={t} x="30" y={168 + i * 32} style={{ fontSize: 20 }}>{t}</text>)}<text x="150" y="366" textAnchor="middle" style={{ fontSize: 16 }}>57</text></g>
    ),
  mail: () => plain('fs-pdf', <><path d="M0 0h300v112H0z" fill="#fff" /><text x="24" y="42" style={{ fontSize: 17 }}>From: Ana</text><text x="24" y="68" style={{ fontSize: 17 }}>To: Bo</text><text x="24" y="98" style={{ fontWeight: 750 }}>Picnic list</text><path d="M0 114h300" stroke="var(--ink)" strokeWidth="2" /></>),
  contacts: (id) =>
    id === 'ics' ? (
      <g><path d="M0 0h300v74H0z" fill="#ef4a5f" /><text x="24" y="50" className="fs-title" style={{ fill: '#fff', fontSize: 34 }}>June</text><path d={`${[0, 1, 2, 3, 4].map((i) => `M20 ${110 + i * 62}h260`).join('')}${[0, 1, 2, 3, 4, 5].map((i) => `M${20 + i * 52} 110v248`).join('')}`} stroke="var(--ink)" opacity=".35" /><circle cx="150" cy="203" r="24" fill="var(--pen)" /><text x="150" y="211" textAnchor="middle" style={{ fill: '#fff', fontWeight: 750 }}>14</text></g>
    ) : (
      <g><circle cx="150" cy="120" r="62" fill="#ffdb57" stroke="#15173a" strokeWidth="3" /><circle cx="150" cy="104" r="20" fill="#15173a" /><path d="M112 158q38-50 76 0" fill="#15173a" /><text x="150" y="230" textAnchor="middle" className="fs-title" style={{ fontSize: 34 }}>Ana Doe</text>{['+91 98765 43210', 'ana@example.com', 'Brings lemons'].map((t, i) => <text key={t} x="150" y={272 + i * 32} textAnchor="middle" style={{ fontSize: 19 }}>{t}</text>)}</g>
    ),
  subtitles: () => <g className="fs-text"><path d="M0 0h300v390H0z" fill="#15173a" />{[['00:12', 'Did you bring ice?'], ['00:14', 'Two bags.'], ['00:17', 'And the lemons?'], ['00:19', 'Twelve.']].map(([t, line], i) => <g key={t}><text x="24" y={76 + i * 78} style={{ fill: '#8fdde0', fontSize: 17 }}>{t}</text><text x="24" y={102 + i * 78} style={{ fill: '#fff', fontSize: 19 }}>{line}</text></g>)}</g>,
  archive: (id) => (
    <g>
      <path d="M0 0h300v390H0z" fill="#e8d6ab" /><path d="M136 0h28v240h-28z" fill="#cdb98a" />
      <path d={Array.from({ length: 12 }, (_, i) => `M${i % 2 ? 150 : 138} ${i * 20 + 4}h12v10h-12z`).join('')} fill="#15173a" />
      <path d="M134 236h32v44a16 16 0 0 1-32 0z" fill="#fff" stroke="#15173a" strokeWidth="3" /><circle cx="150" cy="278" r="6" fill="#15173a" />
      <text x="24" y="352" className="fs-title" style={{ fontSize: 30 }}>picnic.{id.toLowerCase()}</text>
    </g>
  ),
  font: () => <g className="fs-pdf"><path d="M0 84h300M0 214h300M0 250h300" stroke="var(--pen)" opacity=".5" strokeDasharray="6 5" /><text x="24" y="214" style={{ font: '800 170px var(--display)' }}>Aa</text>{['ABCDEFGHIJKLM', 'nopqrstuvwxyz', '0123456789 &?!'].map((t, i) => <text key={t} x="26" y={294 + i * 32} style={{ fontSize: 21, letterSpacing: 1.5 }}>{t}</text>)}</g>,
  other: () => null,
}
const faceOf = (id: string, side: 'from' | 'to') => faces[id] ?? byGroup[formatById.get(id)?.group ?? 'other'](id, side)

export function FormatSheet({ format, side }: { format: string; side: 'from' | 'to' }) {
  const cut = useId()
  return (
    <svg className={`fs fs-${side}`} viewBox="0 0 300 390">
      <defs>
        <clipPath id={cut}>
          <path d="M0 0h256l44 44v346H0z" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${cut})`}>
        <path d="M0 0h300v390H0z" fill="#fff" />
        {faceOf(format, side)}
      </g>
      <path d="M256 0v44h44z" fill="#d3d6e6" />
    </svg>
  )
}
