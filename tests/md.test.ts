import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { bulletLines, Markdown, MarkdownInline } from '../src/renderer/lib/md'

const html = (text: string, streaming = false) => renderToStaticMarkup(createElement(MarkdownInline, { text, streaming }))
const block = (text: string, streaming = false) => renderToStaticMarkup(createElement(Markdown, { text, streaming }))

describe('inline markdown in answers', () => {
  it('renders bold and code instead of raw marks', () => {
    expect(html('Є **функціональне** і `API` тестування')).toBe('Є <strong>функціональне</strong> і <code>API</code> тестування')
  })

  it('never shows a raw ** while a bold word streams in', () => {
    const full = 'Є **функціональне** тестування'
    for (let n = 1; n <= full.length; n++) expect(html(full.slice(0, n), true)).not.toContain('*')
    expect(html(full, true)).toBe(html(full))
  })

  it('hides an open ** after finished bold and around code', () => {
    expect(html('**a** і **b', true)).toBe('<strong>a</strong> і b')
    expect(html('**жирний `код` далі', true)).toBe('жирний <code>код</code> далі')
  })

  it('keeps ** that is not bold: in code, as an operator, and in a finished answer', () => {
    expect(html('`2 ** 10` = 1024', true)).toBe('<code>2 ** 10</code> = 1024')
    expect(html('2 ** 10 = 1024', true)).toBe('2 ** 10 = 1024')
    expect(html('**kwargs — словарь')).toBe('**kwargs — словарь')
  })

  it('leaves plain text as it is', () => {
    expect(html('просто текст, 2 * 3')).toBe('просто текст, 2 * 3')
    expect(html('', true)).toBe('')
  })
})

describe('an answer cannot inject HTML', () => {
  const evil = ['<img src=x onerror=alert(1)>', '<script>alert(1)</script>', '</li><b onclick="x">', '[x](javascript:alert(1))', '&lt;b&gt;']
  const wraps = [(s: string) => s, (s: string) => `**${s}**`, (s: string) => `\`${s}\``, (s: string) => `**${s}`]
  const tags = (out: string) => new Set([...out.matchAll(/<\/?([a-z0-9]+)([^>]*)>/gi)].map((m) => `${m[1]}${m[2]}`))

  it('inline', () => {
    for (const e of evil)
      for (const w of wraps)
        for (const streaming of [true, false]) for (const tag of tags(html(w(e), streaming))) expect(['strong', 'code']).toContain(tag)
  })

  it('in blocks', () => {
    const allowed = ['div class="md"', 'div', 'p', 'ul', 'li', 'h4', 'pre', 'strong', 'code']
    for (const e of evil)
      for (const w of wraps)
        for (const line of ['', '- ', '# ', '```\n']) for (const tag of tags(block(line + w(e), true))) expect(allowed).toContain(tag)
  })

  it('shows the source text instead', () => {
    expect(html('<b>x</b>')).toBe('&lt;b&gt;x&lt;/b&gt;')
  })
})

describe('markdown blocks while streaming', () => {
  it('hides an open ** only in the last line', () => {
    expect(block('- **kwargs\n- **гот', true)).toBe('<div class="md"><ul><li>**kwargs</li><li>гот</li></ul></div>')
    expect(block('# **Заг', true)).toBe('<div class="md"><h4>Заг</h4></div>')
    expect(block('абзац **кон', true)).toBe('<div class="md"><p>абзац кон</p></div>')
    expect(block('**kwargs\n\nдальше', true)).toBe('<div class="md"><p>**kwargs</p><p>дальше</p></div>')
  })

  it('is unchanged for a finished answer', () => {
    expect(block('# З\n\n- **a** `b`\n1. c\n\nтекст\n```js\nx ** 2\n```')).toBe(
      '<div class="md"><h4>З</h4><ul><li><strong>a</strong> <code>b</code></li><li>c</li></ul><p>текст</p><pre>x ** 2</pre></div>'
    )
  })
})

describe('bulletLines', () => {
  it('drops the marker but not the bold that opens a line', () => {
    expect(bulletLines('• один\n- два\n* **три** x\n**четыре** y\n\n  •  **пять**\n')).toEqual(['один', 'два', '**три** x', '**четыре** y', '**пять**'])
  })
})
