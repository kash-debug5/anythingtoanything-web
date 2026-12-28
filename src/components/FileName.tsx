/** Shortens a long file name in the middle, so the part that differs (page, number, type) stays visible. */
export function FileName({ name, className }: { name: string; className?: string }) {
  const cut = name.length > 24 ? name.length - 12 : name.length
  return (
    <span className={`fname ${className ?? ''}`} title={name}>
      <span className="sr">{name}</span>
      <span aria-hidden="true">{name.slice(0, cut)}</span>
      <i aria-hidden="true">{name.slice(cut)}</i>
    </span>
  )
}
