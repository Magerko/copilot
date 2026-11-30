import { Fragment, type ReactNode } from 'react'

/** Minimal markdown → React (no HTML injection path): headings, lists, fenced code, inline code, bold. */
export function Markdown({ text, streaming = false }: { text: string; streaming?: boolean }) {
  const blocks: ReactNode[] = []
  const lines = text.replace(/\r/g, '').split('\n')
  let i = 0
  let key = 0
  // Only the last line can still be growing.
  const inline = (s: string) => <MarkdownInline text={s} streaming={streaming && i >= lines.length} />
  while (i < lines.length) {
    const line = lines[i]
    if (/^```/.test(line)) {
      const body: string[] = []
      i++
      while (i < lines.length && !/^```/.test(lines[i])) body.push(lines[i++])
      i++
      blocks.push(<pre key={key++}>{body.join('\n')}</pre>)
      continue
    }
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
    while (i < lines.length && lines[i].trim() && !/^(```|#{1,6}\s|\s*([-*•]|\d+[.)])\s+)/.test(lines[i])) para.push(lines[i++])
    blocks.push(<p key={key++}>{inline(para.join(' '))}</p>)
  }
  return <div className="md">{blocks}</div>
}

/** Bold and code only, for one-line answers and bullets that must not become blocks. */
export function MarkdownInline({ text, streaming = false }: { text: string; streaming?: boolean }) {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g)
  if (streaming) hideOpenBold(parts)
  return parts.map((p, i) =>
    p.startsWith('`') && p.endsWith('`') && p.length > 1 ? (
      <code key={i}>{p.slice(1, -1)}</code>
    ) : p.startsWith('**') && p.endsWith('**') && p.length > 4 ? (
      <strong key={i}>{p.slice(2, -2)}</strong>
    ) : (
      <Fragment key={i}>{p}</Fragment>
    )
  )
}

/** While an answer streams, «**» arrives before its pair; I hide it instead of flashing raw asterisks. Even items are plain text. */
function hideOpenBold(parts: string[]): void {
  const last = parts.length - 1
  parts[last] = parts[last].replace(/\*{1,2}$/, '')
  for (let i = last; i >= 0; i -= 2) {
    const at = parts[i].search(/\*\*(?=\S)(?!.*\*\*)/s)
    if (at < 0) continue
    parts[i] = parts[i].slice(0, at) + parts[i].slice(at + 2)
    return
  }
}

/** The lines of a bullet list without their markers; a line may open with bold instead of a marker. */
export function bulletLines(text: string): string[] {
  return text
    .split('\n')
    .map((l) => l.replace(/^\s*(?:[•-]|\*(?!\*))?\s*/, '').trim())
    .filter(Boolean)
}
