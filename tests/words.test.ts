// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { toMarkdownText, toPlain } from '../src/lib/convert/docs'

const page = (html: string) => ({ title: 'Seeds', html })

describe('words of a document', () => {
  it('writes headings, lists, tables and links as Markdown', async () => {
    const html = '<h1><strong>Seeds</strong></h1><p>A * B_c</p><ul><li>One</li><li>Two</li></ul><table><tr><td><p>Name</p></td><td><p>Lent</p></td></tr><tr><td><p>Bean</p><p>sprout</p></td><td><p>a|b</p></td></tr></table><p>Read the <a href="https://example.com/a">seed guide</a> today</p>'
    expect(await toMarkdownText(page(html))).toBe('# Seeds\n\nA \\* B\\_c\n\n- One\n- Two\n\n| Name | Lent |\n| --- | --- |\n| Bean sprout | a\\|b |\n\nRead the [seed guide](https://example.com/a) today\n')
  })
  it('gives every row of a table the same number of cells', async () => {
    const md = await toMarkdownText(page('<table><tr><th>Summary</th></tr><tr><td>Tax *</td><td>1</td></tr><tr><td colspan="2">All</td></tr></table>'))
    expect(md.trim().split('\n').map((l) => l.replace(/\\\|/g, '').split('|').length)).toEqual([4, 4, 4, 4])
    expect(md).toContain('| Tax \\* | 1 |')
  })
  it('keeps a heading that spans the whole table', async () => expect(await toMarkdownText(page('<table><tr><td colspan="2">Detail</td></tr><tr><td>VAT</td><td>0</td></tr></table>'))).toBe('| Detail |  |\n| --- | --- |\n| VAT | 0 |\n'))
  it('keeps hand-numbered lines as a list', async () => expect(await toMarkdownText(page('<p>1. Dig</p><p>2. Sow</p>'))).toBe('1. Dig\n\n2. Sow\n'))
  it('keeps words in a cell apart when only the text is kept', () => expect(toPlain(page('<table><tr><td><p>Web</p><p>Invoice</p></td><td>4.11</td></tr></table><p>End</p>'))).toBe('Web Invoice\t4.11\n\nEnd\n'))
})
