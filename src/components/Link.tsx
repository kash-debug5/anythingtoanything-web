import type { AnchorHTMLAttributes } from 'react'
import { hrefFor, navigate } from '../lib/router'

/** A real link, so it can be opened in a new tab, copied and followed by search engines. */
export function Link({ to, onClick, ...rest }: { to: string } & AnchorHTMLAttributes<HTMLAnchorElement>) {
  return (
    <a
      href={hrefFor(to)}
      onClick={(e) => {
        onClick?.(e)
        if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
        e.preventDefault()
        navigate(to)
      }}
      {...rest}
    />
  )
}
