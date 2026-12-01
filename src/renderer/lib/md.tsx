import { Fragment, type ReactNode } from 'react'

interface Piece {
  code: boolean
  text: string
}

// I draw a streaming answer up to 30 times a second, so a model that has run away must not make that slow.
const MAX_PARSED = 20_000

/** What gets parsed and what is shown as it is. */
function limit(text: string): [head: string, rest: string] {
  if (text.length <= MAX_PARSED) return [text, '']
  const line = text.lastIndexOf('\n', MAX_PARSED - 1) + 1
  let at = line > MAX_PARSED / 2 ? line : MAX_PARSED
  if ((text.charCodeAt(at - 1) & 0xfc00) === 0xd800) at--
  return [text.slice(0, at), text.slice(at)]
}

const BLANKS = /[^\S\n]*/y
const TICKS = /`*/y
const LANG = /[\w+#.-]*/y

/** Where the run of what the sticky pattern matches ends. */
function skip(run: RegExp, text: string, at: number): number {
  run.lastIndex = at
  run.test(text)
  return run.lastIndex
}

/** Where the blanks that end at that position start; a pattern anchored only at its end tries every one of them in turn. */
function blanksBefore(text: string, at: number): number {
  while (at > 0 && text[at - 1] !== '\n' && /\s/.test(text[at - 1])) at--
  return at
}

function ticksBefore(text: string, at: number): number {
  while (at > 0 && text[at - 1] === '`') at--
  return at
}

/** Minimal markdown → React (no HTML injection path): headings, lists, fenced code, inline code, bold. */
export function Markdown({ text, streaming = false }: { text: string; streaming?: boolean }) {
  const blocks: ReactNode[] = []
  const [head, rest] = limit(text.replace(/\r/g, ''))
  if (rest) streaming = false
  const pieces = splitFences(head, streaming)
  let key = 0
  for (const [n, piece] of pieces.entries()) {
    if (piece.code) {
      blocks.push(<pre key={key++}>{piece.text}</pre>)
      continue
    }
    const lines = piece.text.split('\n')
    let i = 0
    // Only the last line can still be growing.
    const inline = (s: string) => <MarkdownInline text={s} streaming={streaming && n === pieces.length - 1 && i >= lines.length} />
    while (i < lines.length) {
      const line = lines[i]
      if (/^#{1,6}\s/.test(line)) {
        i++
        blocks.push(<h4 key={key++}>{inline(line.replace(/^#+\s*/, ''))}</h4>)
        continue
      }
      if (/^\s*([-*•]|\d+[.)])\s+/.test(line)) {
        const items: string[] = []
        while (i < lines.length && /^\s*([-*•]|\d+[.)])\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*([-*•]|\d+[.)])\s+/, ''))
        blocks.push(
          <ul key={key++}>
            {items.map((it, j) => (
              <li key={j}>{j < items.length - 1 ? <MarkdownInline text={it} /> : inline(it)}</li>
            ))}
          </ul>
        )
        continue
      }
      if (!line.trim()) {
        i++
        continue
      }
      const para: string[] = []
      while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|\s*([-*•]|\d+[.)])\s+)/.test(lines[i])) para.push(lines[i++])
      blocks.push(<p key={key++}>{inline(para.join(' '))}</p>)
    }
  }
  if (rest) blocks.push(<p key={key++} style={{ whiteSpace: 'pre-wrap' }}>{rest}</p>)
  return <div className="md">{blocks}</div>
}

/** Bold and code only, for one-line answers and bullets that must not become blocks. */
export function MarkdownInline({ text, streaming = false }: { text: string; streaming?: boolean }) {
  const [head, rest] = limit(text.replace(/\r/g, ''))
  if (rest) streaming = false
  const pieces = splitFences(head, streaming)
  const out = pieces.map((p, i) =>
    p.code ? <pre key={i}>{p.text}</pre> : <Fragment key={i}>{bold(codeSpans(p.text), streaming && i === pieces.length - 1)}</Fragment>
  )
  if (rest) out.push(<span key="rest" style={{ whiteSpace: 'pre-wrap' }}>{rest}</span>)
  return out
}

/** Cuts out code fences that span lines; one that opens and closes within a line is left to codeSpans. */
function splitFences(text: string, streaming: boolean): Piece[] {
  const pieces: Piece[] = []
  let done = 0
  const push = (code: boolean, s: string) => {
    if (code ? s : s.trim()) pieces.push({ code, text: s })
  }
  for (let from = 0; ; ) {
    const at = text.indexOf('```', from)
    if (at < 0) break
    const start = skip(TICKS, text, at)
    const ticks = text.slice(at, start)
    const eol = skip(BLANKS, text, skip(LANG, text, skip(BLANKS, text, start)))
    const lang = text[eol] === '\n' ? text.slice(start, eol + 1) : ''
    const close = text.indexOf(ticks, start + lang.length)
    const body = text.slice(start + lang.length, close < 0 ? undefined : close)
    if (close < 0 && !lang) {
      // The name of the language is still being written.
      if (streaming && /^[\w+#.-]*$/.test(body)) text = text.slice(0, at)
      break
    }
    from = close < 0 ? text.length : skip(TICKS, text, close)
    if (!lang && !body.includes('\n')) continue
    const edge = blanksBefore(text, at)
    const indent = edge === 0 || text[edge - 1] === '\n' ? text.slice(edge, at) : ''
    const code = streaming && close < 0 ? withoutClosing(body) : body
    push(false, text.slice(done, at))
    push(true, (indent ? `\n${code}`.replaceAll(`\n${indent}`, '\n').slice(1) : code).trimEnd())
    done = from
  }
  push(false, text.slice(done))
  return pieces
}

/** The code of a fence that is still open, without the first marks of the closing one. */
function withoutClosing(code: string): string {
  const ticks = Math.max(ticksBefore(code, code.length), code.length - 2)
  if (ticks === code.length) return code
  const end = blanksBefore(code, ticks)
  return code.slice(0, code[end - 1] === '\n' ? end - 1 : end)
}

/** A code span ends at a run of as many backticks as it starts with. */
function codeSpans(text: string): Piece[] {
  const runs = [...text.matchAll(/`+/g)]
  const next: (number | undefined)[] = []
  const nearest = new Map<number, number>()
  for (let i = runs.length - 1; i >= 0; i--) {
    next[i] = nearest.get(runs[i][0].length)
    nearest.set(runs[i][0].length, i)
  }
  const pieces: Piece[] = []
  let done = 0
  for (let i = 0; i < runs.length; i++) {
    const end = next[i]
    if (end === undefined) continue
    const code = text.slice(runs[i].index + runs[i][0].length, runs[end].index)
    const padded = code.startsWith(' ') && code.endsWith(' ') && code.trim()
    pieces.push({ code: false, text: text.slice(done, runs[i].index) }, { code: true, text: padded ? code.slice(1, -1) : code })
    done = runs[end].index + runs[end][0].length
    i = end
  }
  return [...pieces, { code: false, text: text.slice(done) }]
}

/** While an answer streams, a mark arrives before its pair; I hide it instead of flashing raw asterisks and backticks. */
function bold(pieces: Piece[], streaming: boolean): ReactNode[] {
  if (streaming) {
    const last = pieces[pieces.length - 1]
    last.text = last.text.slice(0, ticksBefore(last.text, last.text.length)).replace(/(^|[\s(*«"'])`+(?=[^\s`])([^`]*)$/, '$1$2')
  }
  const out: ReactNode[] = []
  let open = -1
  const add = (s: string) => {
    if (s) out.push(<Fragment key={out.length}>{s}</Fragment>)
  }
  pieces.forEach(({ code, text }, n) => {
    if (code) {
      out.push(<code key={out.length}>{text}</code>)
      return
    }
    let done = 0
    for (let i = text.indexOf('**'); i >= 0; i = text.indexOf('**', i)) {
      // Next to a mark at the edge of the text stands a code span, if anything.
      const before = i > 0 ? text[i - 1] : n > 0 ? '`' : ' '
      const after = text[i + 2] ?? (n < pieces.length - 1 ? '`' : ' ')
      const closes = open >= 0 && /\S/.test(before)
      if (!closes && !/[^\s*]/.test(after)) {
        i++
        continue
      }
      add(text.slice(done, i))
      if (closes) {
        const inside = out.splice(open).slice(1)
        out.push(<strong key={out.length}>{inside}</strong>)
        open = -1
      } else {
        open = out.length
        out.push('**')
      }
      i += 2
      done = i
    }
    const rest = text.slice(done)
    add(streaming && n === pieces.length - 1 ? rest.replace(/\*{1,2}$/, '') : rest)
  })
  if (streaming && open >= 0) out.splice(open, 1)
  return out
}

/** The lines of a bullet list without their markers; a line may open with bold instead of a marker, and a code fence stays with its bullet. */
export function bulletLines(text: string): string[] {
  const out: string[] = []
  let fenced = false
  for (const line of text.replace(/\r/g, '').split('\n')) {
    if (out.length && (fenced || /^\s*```/.test(line))) out[out.length - 1] += `\n${line}`
    else out.push(line.replace(/^\s*(?:[•-]|\*(?!\*))?\s*/, '').trim())
    if (line.split('```').length % 2 === 0) fenced = !fenced
    if (!out[out.length - 1]) out.pop()
  }
  return out
}
