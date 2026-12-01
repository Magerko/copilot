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

describe('code fences in short answers', () => {
  it('a fence over several lines becomes a block without its language', () => {
    expect(html('Так: ```js\nlet a = 1\n``` и всё')).toBe('Так: <pre>let a = 1</pre> и всё')
    expect(html('```\nx ** 2 `y`\n```')).toBe('<pre>x ** 2 `y`</pre>')
    expect(html('```c++\r\nint a;\r\n\r\nint b;\r\n```')).toBe('<pre>int a;\n\nint b;</pre>')
  })

  it('a fence within one line is code, and so are double backticks', () => {
    expect(html('Вызов ```a(b)``` тут')).toBe('Вызов <code>a(b)</code> тут')
    expect(html('``двойные`` и `` `один` ``')).toBe('<code>двойные</code> и <code>`один`</code>')
  })

  it('a fence that was never closed still is code, a stray mark is not', () => {
    expect(html('Так:\n```py\nprint(1)')).toBe('Так:\n<pre>print(1)</pre>')
    expect(html('знак ``` в тексте')).toBe('знак ``` в тексте')
    expect(html('апостроф ` один')).toBe('апостроф ` один')
  })

  it('never shows raw marks while a block streams in', () => {
    const full = 'Так: ```js\nlet a = **b`c`\nlet d\n```'
    for (let n = 1; n <= full.length; n++) {
      const out = html(full.slice(0, n), true)
      expect(out.replace(/<pre>[^]*<\/pre>/, ''), JSON.stringify(full.slice(0, n))).not.toMatch(/`|js/)
      expect(out).not.toContain('```')
    }
    for (const piece of ['`ко', '``ко`', 'a (`ко', '**a `ко', '```SELECT 1', 'x ``']) expect(html(piece, true), piece).not.toMatch(/[`*]/)
    expect(html('it`s more', true)).toBe('it`s more')
    expect(html('2 ` 3 more', true)).toBe('2 ` 3 more')
  })
})

describe('code inside bold', () => {
  it('is code, not backticks', () => {
    expect(html('**жирный с `кодом` внутри**')).toBe('<strong>жирный с <code>кодом</code> внутри</strong>')
    expect(html('**`a`**, **`b` c** и `**`')).toBe('<strong><code>a</code></strong>, <strong><code>b</code> c</strong> и <code>**</code>')
  })

  it('an operator with spaces around it is not a mark', () => {
    expect(html('2 ** 10 и 3 ** 4')).toBe('2 ** 10 и 3 ** 4')
    expect(html('**kwargs и **args**')).toBe('**kwargs и <strong>args</strong>')
    expect(html('***x***')).toBe('*<strong>x</strong>*')
  })
})

describe('fences in blocks and bullets', () => {
  it('a fence may open in the middle of a line or inside a list', () => {
    expect(block('Вот: ```js\na\n```\nдальше\n- x\n  ```\n  if b:\n    c\n  ```\n- y')).toBe(
      '<div class="md"><p>Вот: </p><pre>a</pre><p>дальше</p><ul><li>x</li></ul><pre>if b:\n  c</pre><ul><li>y</li></ul></div>'
    )
  })

  it('hides an open ** in the text behind a block, but not inside it', () => {
    expect(block('```\n**a\n```\n**гот', true)).toBe('<div class="md"><pre>**a</pre><p>гот</p></div>')
    expect(block('```js\nx = `a', true)).toBe('<div class="md"><pre>x = `a</pre></div>')
  })

  it('a bullet keeps its block, blank lines and dashes included', () => {
    const bullets = bulletLines('• Пример:\n```js\nlet a\n\n- 1\n```\n• второй ```x``` тут\n- третий')
    expect(bullets).toEqual(['Пример:\n```js\nlet a\n\n- 1\n```', 'второй ```x``` тут', 'третий'])
    expect(html(bullets[0])).toBe('Пример:\n<pre>let a\n\n- 1</pre>')
    expect(bulletLines('```sh\nls\n```\n• a')).toEqual(['```sh\nls\n```', 'a'])
  })

  it('cannot inject HTML or links either', () => {
    const evil = ['<img src=x onerror=alert(1)>', '</pre><script>alert(1)</script>', '[x](javascript:alert(1))', 'https://evil.example', '</strong><a href="x">']
    for (const e of evil)
      for (const s of ['```js\n' + e, '```js\n' + e + '\n```', '```' + e + '```', '``' + e + '``', '**`' + e + '` b**', '```' + e + '\nx\n```'])
        for (const streaming of [true, false])
          for (const out of [html(s, streaming), block(s, streaming)])
            for (const [, tag] of out.matchAll(/<\/?([^\s>]+)[^>]*>/g)) expect(['div', 'p', 'pre', 'code', 'strong'], out).toContain(tag)
  })
})

describe('a hostile or endless answer', () => {
  const N = 19_900
  const text = (out: string) => out.replace(/<[^>]*>/g, '')

  it.each([
    ['a fence, blanks and no end of line', '```' + ' '.repeat(N) + '!'],
    ['an open fence of blanks', '```\n' + ' '.repeat(N) + 'x'],
    ['a code span that starts with a blank', '` ' + 'a '.repeat(N / 2) + 'x`'],
    ['a long run of backticks', 'a ' + '`'.repeat(N) + ' a']
  ])('does not take long: %s', (_, s) => {
    for (const render of [html, block]) {
      render(s, true)
      const t0 = performance.now()
      // A third of a second of streaming. It takes about 10 ms; the patterns I used before needed 500 and more.
      for (let i = 0; i < 10; i++) render(s, true)
      expect(performance.now() - t0).toBeLessThan(300)
    }
  })

  it('is drawn as text from some point on, and nothing of it is lost', () => {
    const bold = '**a** '.repeat(8000)
    for (const render of [html, block]) {
      for (const streaming of [true, false]) {
        const out = render(bold, streaming)
        expect(out.split('<strong>').length - 1).toBe(Math.floor(20_000 / 6))
        expect(text(out).replaceAll('*', '').trim()).toBe('a '.repeat(8000).trim())
      }
    }
    const lines = Array.from({ length: 5000 }, (_, i) => `- строка ${i} <b>`).join('\n')
    const shown = text(block(lines)).replace(/&lt;b&gt;/g, '')
    for (const i of [0, 1200, 2500, 4999]) expect(shown).toContain(`строка ${i} `)
    expect(block(lines)).not.toContain('<b>')
    expect(block('```js\n' + 'x = 1\n'.repeat(5000) + '```\nконец').match(/x = 1/g)).toHaveLength(5000)
  })

  it('keeps the marks and the characters where it changes', () => {
    for (const render of [html, block]) {
      expect(text(render('a'.repeat(19_998) + '**b' + 'c'.repeat(100), true))).toBe('a'.repeat(19_998) + '**b' + 'c'.repeat(100))
      expect(render('a'.repeat(19_999) + '\u{1f600}' + 'c'.repeat(100))).toContain('\u{1f600}')
    }
  })
})
