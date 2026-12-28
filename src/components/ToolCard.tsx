import type { CSSProperties, MouseEvent } from 'react'
import { stockOf } from '../data/stocks'
import type { Tool } from '../data/tools'
import { Link } from './Link'
import { ToolIcon } from './ToolIcon'

/** Names the clicked icon so it morphs into the tool page's icon. */
function lift(e: MouseEvent<HTMLAnchorElement>) {
  document.querySelectorAll<SVGElement>('.tool-icon').forEach((i) => (i.style.viewTransitionName = ''))
  const icon = e.currentTarget.querySelector<SVGElement>('.tool-icon')
  if (icon) icon.style.viewTransitionName = 'tool-icon'
}

export const stockStyle = (tool: Tool) => ({ '--stock': stockOf(tool) }) as CSSProperties

export function ToolCard({ tool }: { tool: Tool }) {
  return (
    <Link to={tool.id} className="card" style={stockStyle(tool)} onClick={lift}>
      <ToolIcon tool={tool} />
      <h3>
        {tool.name}
        {tool.preview && <span className="tag">Preview</span>}
      </h3>
      <p>{tool.blurb}</p>
    </Link>
  )
}

export function ToolRow({ tool, onClick }: { tool: Tool; onClick?: () => void }) {
  return (
    <Link to={tool.id} className="tool-row" style={stockStyle(tool)} onClick={onClick}>
      <ToolIcon tool={tool} size={28} />
      <span>{tool.name}</span>
    </Link>
  )
}
