import { describe, expect, it } from 'vitest'
import { articles } from '../src/data/content'
import { guides } from '../src/data/guides'
import { factsFor, metaFor, pageRoutes } from '../src/data/meta'
import { toolById, tools } from '../src/data/tools'
import { hrefFor, routeFrom } from '../src/lib/router'

describe('addresses', () => {
  it('turns every page into an address and back', () => {
    for (const route of [...pageRoutes, 'run-a b&c']) {
      const url = new URL(hrefFor(route), 'https://example.com')
      expect(routeFrom(url.pathname, url.search)).toBe(route)
    }
  })
  it('accepts addresses with and without the last slash or file name', () => {
    for (const path of ['/merge-pdf', '/merge-pdf/', '/merge-pdf/index.html']) expect(routeFrom(path)).toBe('merge-pdf')
    expect(routeFrom('/index.html')).toBe('home')
    expect(routeFrom('/run/')).toBe('run')
  })
})

describe('pages', () => {
  it('has a guide with three steps and real answers for every tool', () => {
    expect(Object.keys(guides).sort()).toEqual(tools.map((t) => t.id).sort())
    for (const g of Object.values(guides)) {
      expect(g.steps).toHaveLength(3)
      expect(g.questions.length).toBeGreaterThan(1)
    }
  })
  it('gives every page its own title, and a description that fits a search result', () => {
    const titles = pageRoutes.map((r) => metaFor(r).title)
    expect(new Set(titles).size).toBe(titles.length)
    for (const r of pageRoutes) expect(metaFor(r).description.length, r).toBeLessThanOrEqual(200)
  })
  it('covers every article, and hides pages that hold placeholder text or no real result', () => {
    for (const id of Object.keys(articles)) expect(pageRoutes).toContain(id)
    for (const r of ['pricing', 'privacy', 'terms', 'me', 'translate-pdf', 'nope']) expect(metaFor(r).hidden, r).toBe(true)
  })
  it('tells search engines only what the page shows', () => {
    const facts = JSON.stringify(factsFor('merge-pdf', 'https://example.com/merge-pdf/'))
    for (const [q] of guides['merge-pdf'].questions) expect(facts).toContain(JSON.stringify(q).slice(1, -1))
    expect(factsFor('help', 'https://example.com/help/')).toBeNull()
    expect(toolById.size).toBe(tools.length)
  })
})
