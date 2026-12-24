import type { ChatRequest, ModelInfo, StreamChunk, ThinkingMode } from '@shared/types'
import { joinUrl, type AdapterDeps, type ProviderAdapter } from './adapter'
import { fromHttp } from './errors'
import { readSse } from './sse'

// Thoughts count towards maxOutputTokens and are billed as output. A short limit went entirely on them and the answer came
// out empty, so a model that thinks gets this much on top; the answer itself is still cut at the limit it was asked for.
const THOUGHTS_RESERVE = 2048

type Thinking = { thinkingLevel: 'minimal' | 'low' } | { thinkingBudget: number }

/** How little a model can be asked to think, least first; null when its name says it does not think at all. "off" asks a long answer for as little as a short one. */
export function thinkingOptions(model: string, maxTokens: number, mode?: ThinkingMode): Thinking[] | null {
  const [, major, minor] = /gemini-(\d+)(?:\.(\d+))?/i.exec(model) ?? []
  const quick = maxTokens <= 400 || mode === 'off'
  if (major === '2' && minor === '5') return [{ thinkingBudget: !quick ? 1024 : /flash/i.test(model) ? 0 : 128 }]
  if (major ? Number(major) < 3 : !/^gemini-.*-latest$/i.test(model)) return null
  const minimal = /flash/i.test(model) && (quick || /lite/i.test(model))
  return [...(minimal ? [{ thinkingLevel: 'minimal' as const }] : []), { thinkingLevel: 'low' }]
}

export class GeminiAdapter implements ProviderAdapter {
  /** How many of its thinking options a model has rejected, and the models seen to think whatever their name says. */
  private rejected = new Map<string, number>()
  private thinks = new Set<string>()

  constructor(private deps: AdapterDeps) {}

  private headers(): Record<string, string> {
    return { 'content-type': 'application/json', 'x-goog-api-key': this.deps.apiKey ?? '' }
  }

  async listModels(signal?: AbortSignal): Promise<ModelInfo[]> {
    const res = await this.deps.fetch(joinUrl(this.deps.cfg.baseUrl, 'models?pageSize=200'), { headers: this.headers(), signal })
    if (!res.ok) throw fromHttp(res.status, await res.text(), res.headers)
    const j = (await res.json()) as {
      models?: { name: string; displayName?: string; supportedGenerationMethods?: string[] }[]
    }
    return (j.models ?? [])
      .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
      .map((m) => ({ id: m.name.replace(/^models\//, ''), label: m.displayName, vision: /gemini/i.test(m.name) ? true : null }))
  }

  async *stream(req: ChatRequest, signal: AbortSignal): AsyncIterable<StreamChunk> {
    const system = req.messages
      .filter((m) => m.role === 'system')
      .map((m) => m.content)
      .join('\n\n')
    const contents = req.messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [...(m.images ?? []).map((img) => ({ inline_data: { mime_type: img.mime, data: img.base64 } })), { text: m.content }]
      }))
    const options = thinkingOptions(req.model, req.maxTokens, req.thinking)
    const reserve = options || this.thinks.has(req.model) ? THOUGHTS_RESERVE : 0
    const url = joinUrl(this.deps.cfg.baseUrl, `models/${encodeURIComponent(req.model)}:streamGenerateContent?alt=sse`)
    const send = (thinking: Thinking | undefined) => {
      const body = {
        contents,
        ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
        generationConfig: {
          maxOutputTokens: req.maxTokens + reserve,
          temperature: req.temperature,
          ...(thinking && { thinkingConfig: thinking })
        }
      }
      return this.deps.fetch(url, { method: 'POST', headers: this.headers(), body: JSON.stringify(body), signal })
    }
    const key = `${req.model}#${options?.length ?? 0}`
    let skip = this.rejected.get(key) ?? 0
    let res = await send(options?.[skip])
    while (res.status === 400 && options?.[skip]) {
      const detail = await res.text()
      if (!/thinking/i.test(detail)) throw fromHttp(res.status, detail, res.headers)
      this.rejected.set(key, ++skip)
      res = await send(options[skip])
    }
    if (!res.ok || !res.body) throw fromHttp(res.status, await res.text(), res.headers)
    let usage: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number } | undefined
    for await (const ev of readSse(res.body, signal)) {
      let j: {
        candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[]
        usageMetadata?: typeof usage
        error?: unknown
      }
      try {
        j = JSON.parse(ev.data)
      } catch {
        continue
      }
      if (j.error) throw fromHttp(500, ev.data)
      for (const p of j.candidates?.[0]?.content?.parts ?? []) if (p.text && !p.thought) yield { type: 'text', text: p.text }
      if (j.usageMetadata) usage = j.usageMetadata
      // The reserve is for thoughts only: the answer stops where it did without one.
      if (reserve && (usage?.candidatesTokenCount ?? 0) >= req.maxTokens) break
    }
    if (usage?.thoughtsTokenCount) this.thinks.add(req.model)
    if (usage)
      yield { type: 'usage', inputTokens: usage.promptTokenCount ?? 0, outputTokens: (usage.candidatesTokenCount ?? 0) + (usage.thoughtsTokenCount ?? 0) }
  }
}
