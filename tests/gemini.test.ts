import { describe, expect, it } from 'vitest'
import { BudgetManager } from '../src/main/budget/budget'
import { GeminiAdapter, thinkingOptions } from '../src/main/providers/gemini'
import { runStream } from '../src/main/providers/runner'
import type { ChatRequest, ProviderConfig } from '../src/shared/types'

interface Sent {
  generationConfig: { maxOutputTokens: number; thinkingConfig?: { thinkingLevel?: string; thinkingBudget?: number } }
}

/** Answers like the API: thoughts come first and count towards maxOutputTokens, one word is one token. */
function server(thoughts: number, words = 30, rejects: (cfg: Sent['generationConfig']) => string | null = () => null) {
  const sent: Sent[] = []
  const state = { cancelled: false }
  const fetch = async (_url: unknown, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as Sent
    sent.push(body)
    const cfg = body.generationConfig
    const why = rejects(cfg)
    if (why) return new Response(JSON.stringify({ error: { code: 400, message: why, status: 'INVALID_ARGUMENT' } }), { status: 400 })
    const spent = Math.min(thoughts, cfg.maxOutputTokens)
    const said = Math.min(words, cfg.maxOutputTokens - spent)
    const usage = (n: number) => ({ promptTokenCount: 1000, candidatesTokenCount: n, ...(spent && { thoughtsTokenCount: spent }) })
    const events: unknown[] = Array.from({ length: said }, (_, i) => ({ candidates: [{ content: { parts: [{ text: `w${i} ` }] } }], usageMetadata: usage(i + 1) }))
    events.push({ candidates: [{ finishReason: said < words ? 'MAX_TOKENS' : 'STOP' }], usageMetadata: usage(said) })
    const stream = new ReadableStream<Uint8Array>({
      pull(c) {
        c.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(events.shift())}\n\n`))
        if (!events.length) c.close()
      },
      cancel: () => void (state.cancelled = true)
    })
    return new Response(stream, { status: 200, headers: { 'content-type': 'text/event-stream' } })
  }
  const cfg: ProviderConfig = {
    id: 'g',
    label: 'G',
    preset: 'gemini',
    protocol: 'gemini',
    baseUrl: 'http://127.0.0.1:1',
    hasKey: true,
    allowFallback: false,
    timeoutMs: 5000
  }
  const adapter = new GeminiAdapter({ cfg, apiKey: 'k', fetch: fetch as never })
  const ask = (model: string, maxTokens = 220) => {
    const req: ChatRequest = { model, messages: [{ role: 'user', content: 'q' }], maxTokens, temperature: 0 }
    return runStream(adapter, req, new AbortController().signal, { onText: () => {} }, { timeoutMs: 5000, retries: 0 })
  }
  const configs = () => sent.map((s) => s.generationConfig.thinkingConfig)
  return { ask, sent, state, configs }
}

describe('Gemini thoughts and the limit of the answer', () => {
  it('thoughts do not eat a short answer', async () => {
    for (const model of ['gemini-3-flash-preview', 'gemini-3.1-pro-preview', 'gemini-2.5-pro', 'gemini-flash-latest']) {
      const { ask } = server(600)
      expect((await ask(model)).text.trim().split(' '), model).toHaveLength(30)
    }
  })

  it('the reserve is for thoughts only: the answer is cut where it was asked to be, and the rest is not generated', async () => {
    const { ask, state } = server(100, 1500)
    const r = await ask('gemini-3-flash-preview')
    expect(r.text.trim().split(' ')).toHaveLength(220)
    expect(r.usage).toMatchObject({ inputTokens: 1000, outputTokens: 320 })
    expect(state.cancelled).toBe(true)
  })

  it('a model that does not think keeps its limit and gets no thinking options', async () => {
    for (const model of ['gemini-2.0-flash', 'gemini-1.5-pro', 'gemma-3-27b-it']) {
      const { ask, sent } = server(0)
      await ask(model)
      expect(sent[0].generationConfig).toEqual({ maxOutputTokens: 220, temperature: 0 })
    }
  })

  it('a model with an unknown name that turns out to think gets the reserve from its next request on', async () => {
    const { ask, sent } = server(600)
    expect((await ask('some-tuned-model')).text).toBe('')
    expect((await ask('some-tuned-model')).text).not.toBe('')
    expect(sent.map((s) => s.generationConfig.maxOutputTokens)).toEqual([220, 220 + 2048])
  })
})

describe('Gemini thoughts in the cost', () => {
  it('are paid as output', async () => {
    const { ask } = server(500)
    const { usage } = await ask('gemini-3-flash-preview')
    expect(usage).toEqual({ inputTokens: 1000, outputTokens: 530, exact: true })
    const limits = { perSessionUsd: 1, perDayUsd: 1, maxConcurrent: 2, requestsPerMinute: 20 }
    const price = { 'g/m': { inputPerMTok: 1, outputPerMTok: 10 } }
    const budget = new BudgetManager(limits as never, price as never, { now: Date.now, spentTodayBefore: () => 0 })
    budget.begin()
    expect(budget.end('g', 'm', false, usage)).toBeCloseTo((1000 + 530 * 10) / 1e6, 10)
  })
})

describe('how much a Gemini model is asked to think', () => {
  it('as little as it can for a short answer', () => {
    expect(thinkingOptions('gemini-3-flash-preview', 220)).toEqual([{ thinkingLevel: 'minimal' }, { thinkingLevel: 'low' }])
    expect(thinkingOptions('gemini-3.1-pro-preview', 360)).toEqual([{ thinkingLevel: 'low' }])
    expect(thinkingOptions('gemini-2.5-flash', 220)).toEqual([{ thinkingBudget: 0 }])
    expect(thinkingOptions('gemini-2.5-flash-lite', 220)).toEqual([{ thinkingBudget: 0 }])
    expect(thinkingOptions('gemini-2.5-pro', 220)).toEqual([{ thinkingBudget: 128 }])
    expect(thinkingOptions('gemini-flash-latest', 220)).toEqual([{ thinkingLevel: 'minimal' }, { thinkingLevel: 'low' }])
  })

  it('a little for a long one, within the reserve', () => {
    expect(thinkingOptions('gemini-3.6-flash', 1100)).toEqual([{ thinkingLevel: 'low' }])
    expect(thinkingOptions('gemini-3.5-flash-lite', 1100)).toEqual([{ thinkingLevel: 'minimal' }, { thinkingLevel: 'low' }])
    expect(thinkingOptions('gemini-2.5-flash', 1800)).toEqual([{ thinkingBudget: 1024 }])
  })

  it('as little as it can for a long answer too when the role turns thinking off', () => {
    expect(thinkingOptions('gemini-3-flash-preview', 1100, 'off')).toEqual([{ thinkingLevel: 'minimal' }, { thinkingLevel: 'low' }])
    expect(thinkingOptions('gemini-3.1-pro-preview', 1100, 'off')).toEqual([{ thinkingLevel: 'low' }])
    expect(thinkingOptions('gemini-2.5-flash', 1800, 'off')).toEqual([{ thinkingBudget: 0 }])
    expect(thinkingOptions('gemini-2.5-flash', 1800, 'low')).toEqual([{ thinkingBudget: 1024 }])
  })

  it('steps on to what the model takes and starts there the next time', async () => {
    const { ask, configs } = server(100, 30, (c) => (c.thinkingConfig?.thinkingLevel === 'minimal' ? 'Thinking level MINIMAL is not supported' : null))
    expect((await ask('gemini-3.8-flash')).text).not.toBe('')
    await ask('gemini-3.8-flash')
    expect(configs()).toEqual([{ thinkingLevel: 'minimal' }, { thinkingLevel: 'low' }, { thinkingLevel: 'low' }])
  })

  it('goes without options when none is taken, but gives up on any other rejection at once', async () => {
    const none = server(100, 30, (c) => (c.thinkingConfig ? 'Unknown name "thinkingConfig"' : null))
    expect((await none.ask('gemini-3-pro-preview')).text).not.toBe('')
    expect(none.configs()).toEqual([{ thinkingLevel: 'low' }, undefined])
    expect(none.sent[1].generationConfig.maxOutputTokens).toBe(220 + 2048)

    const other = server(100, 30, () => 'Request contains an invalid argument.')
    await expect(other.ask('gemini-3-flash-preview')).rejects.toMatchObject({ appError: { code: 'bad_request' } })
    expect(other.sent).toHaveLength(1)
  })
})
