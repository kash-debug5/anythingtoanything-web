import { Link } from './Link'

/** Text with [label](address) links. An address without a scheme is a page on this site. */
export function Prose({ text }: { text: string }) {
  return text.split(/(\[[^\]]+\]\([^)]+\))/).map((part, i) => {
    const [, label, to] = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(part) ?? []
    if (!to) return part
    return to.startsWith('https://') ? (
      <a key={i} href={to}>
        {label}
      </a>
    ) : (
      <Link key={i} to={to}>
        {label}
      </Link>
    )
  })
}
