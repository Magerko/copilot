import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { setLang, t } from '@shared/i18n'
import type { ChatRequest, Profile, ProviderConfig, Settings, Source, StreamChunk } from '@shared/types'
import { BudgetManager } from '../src/main/budget/budget'
import type { ProviderAdapter } from '../src/main/providers/adapter'
import { msgStatus, SessionManager, type ResolvedTarget } from '../src/main/session/manager'
import type { SpeechWait } from '../src/main/session/settle'
import { Db } from '../src/main/storage/db'
import { DEFAULT_SETTINGS, deepMerge } from '../src/main/storage/settings'

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

class FakeAdapter implements ProviderAdapter {
  calls: ChatRequest[] = []
  constructor(
    private reply: (req: ChatRequest) => string,
    private delayMs = 2
  ) {}
  async listModels() {
    return []
  }
  async *stream(req: ChatRequest, signal: AbortSignal): AsyncIterable<StreamChunk> {
    this.calls.push(req)
    for (const word of this.reply(req).split(/(?<= )/)) {
      await sleep(this.delayMs)
      if (signal.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' })
      yield { type: 'text', text: word }
    }
    yield { type: 'usage', inputTokens: 10, outputTokens: 5 }
  }
}

interface SetupOpts {
  local?: boolean
  cloudConsent?: boolean
  delayMs?: number
  failLocal?: boolean
  offline?: boolean
  history?: boolean
  autoAnswer?: boolean
  settleSpeech?: (sources: Source[]) => SpeechWait
  now?: () => number
}

function setup(opts: SetupOpts = {}) {
  const settings: Settings = deepMerge(DEFAULT_SETTINGS, {
    autoAnswer: opts.autoAnswer ?? true,
    history: opts.history ?? false,
    offline: opts.offline ?? false,
    consent: { cloud: opts.cloudConsent ?? false, history: opts.history ?? false }
  })
  const cfg: ProviderConfig = {
    id: 'p',
    label: 'Fake',
    preset: 'custom',
    protocol: 'openai',
    baseUrl: 'http://127.0.0.1:1',
    hasKey: false,
    allowFallback: false,
    timeoutMs: 5000
  }
  const adapter = new FakeAdapter((req) => {
    const user = String(req.messages[req.messages.length - 1].content)
    const q = /<question>\n([^\n]+)\n<\/question>/.exec(user)?.[1] ?? '?'
    return req.maxTokens > 300 ? `• point for ${q}` : `answer for ${q}`
  }, opts.delayMs)
  const target: ResolvedTarget = { cfg, model: 'm', adapter, isLocal: opts.local ?? true }
  const cloud = new FakeAdapter(() => 'cloud answer')
  const cloudTarget: ResolvedTarget = { cfg: { ...cfg, id: 'cloud', label: 'Cloud', allowFallback: true }, model: 'c', adapter: cloud, isLocal: false }
  if (opts.failLocal)
    adapter.stream = async function* () {
      yield* []
      throw new TypeError('fetch failed')
    }
  const profile: Profile = { id: 'default', name: 'Test', preset: 'backend', style: 'natural', notes: '' }
  let n = 0
  const db = new Db(join(mkdtempSync(join(tmpdir(), 'km-mgr-')), 'k.db'))
  const mgr = new SessionManager({
    settings: () => settings,
    db,
    profile: () => profile,
    resolve: () => target,
    fallback: () => cloudTarget,
    // Default limits on purpose: maxConcurrent=2 is what exposed the abort/slot race.
    budget: new BudgetManager(settings.budget, {}, { now: Date.now, spentTodayBefore: () => 0 }),
    newId: () => `id${++n}`,
    now: opts.now ?? Date.now,
    emit: () => {},
    log: () => {},
    settleSpeech: opts.settleSpeech
  })
  return { mgr, adapter, cloud, db }
}

async function until(cond: () => boolean, ms = 2000) {
  const t0 = Date.now()
  while (!cond()) {
    if (Date.now() - t0 > ms) throw new Error('timeout')
    await sleep(5)
  }
}

const heard = (mgr: SessionManager, text: string, startMs: number, endMs: number, source: Source = 'remote') =>
  mgr.onSegment({ sessionId: mgr.snap.sessionId!, segmentId: `s${startMs}`, source, startMs, endMs, text, isFinal: true, lang: 'ru' })

/** Nothing is being spoken. */
const quiet = (): SpeechWait => ({ done: Promise.resolve(), hurry: () => {}, cancel: () => {} })

/** Each press waits until the test lets it through. */
function presses() {
  const waits: { sources: Source[]; finish: () => void; fail: () => void; hurry: ReturnType<typeof vi.fn<() => void>>; cancel: ReturnType<typeof vi.fn<() => void>> }[] = []
  const settleSpeech = (sources: Source[]): SpeechWait => {
    const hurry = vi.fn<() => void>()
    const cancel = vi.fn<() => void>()
    const done = new Promise<void>((resolve, reject) => waits.push({ sources, finish: resolve, fail: () => reject(new Error('settle')), hurry, cancel }))
    return { done, hurry, cancel }
  }
  return { waits, settleSpeech }
}

describe('answer-now during a phrase', () => {
  const GC = 'Как работает сборщик мусора в Java?'
  const THREADS = 'Чем отличается процесс от потока?'

  it('waits for the phrase on screen and answers it, not the previous question', async () => {
    const { waits, settleSpeech } = presses()
    const { mgr, adapter } = setup({ autoAnswer: false, settleSpeech })
    mgr.start({ mode: 'live' })
    heard(mgr, GC, 0, 2000)
    mgr.answerNow('say', 'hotkey')
    await sleep(20)
    expect(adapter.calls).toHaveLength(0)
    heard(mgr, THREADS, 30_000, 32_000)
    waits[0].finish()
    await until(() => mgr.snap.answers.say?.status === 'done')
    expect(mgr.snap.answers.say?.text).toBe(`answer for ${THREADS}`)
  })

  it('listens for its own voice only in practice mode', () => {
    const { waits, settleSpeech } = presses()
    const { mgr } = setup({ settleSpeech })
    mgr.start({ mode: 'live' })
    mgr.answerNow('say', 'hotkey')
    mgr.start({ mode: 'practice' })
    mgr.answerNow('say', 'hotkey')
    expect(waits.map((w) => w.sources)).toEqual([['remote'], ['remote', 'user']])
  })

  it('answers what is known when the wait runs out or fails', async () => {
    for (const end of ['finish', 'fail'] as const) {
      const { waits, settleSpeech } = presses()
      const { mgr } = setup({ autoAnswer: false, settleSpeech })
      mgr.start({ mode: 'live' })
      heard(mgr, GC, 0, 2000)
      mgr.answerNow('say', 'hotkey')
      waits[0][end]()
      await until(() => mgr.snap.answers.say?.status === 'done')
      expect(mgr.snap.answers.say?.text).toBe(`answer for ${GC}`)
    }
  })

  it('a press without any speech says so', async () => {
    const { mgr, adapter } = setup({ settleSpeech: quiet })
    mgr.start({ mode: 'live' })
    mgr.answerNow('say', 'hotkey')
    await until(() => !!mgr.snap.notice)
    expect(adapter.calls).toHaveLength(0)
  })

  it('shows that it waits, and stops showing it when it answers', async () => {
    const { waits, settleSpeech } = presses()
    const { mgr } = setup({ autoAnswer: false, settleSpeech })
    mgr.start({ mode: 'live' })
    heard(mgr, GC, 0, 2000)
    expect(mgr.snap.answerPending).toBe(false)
    mgr.answerNow('say', 'hotkey')
    expect(mgr.snap.answerPending).toBe(true)
    waits[0].finish()
    await until(() => mgr.snap.answers.say?.status === 'done')
    expect(mgr.snap.answerPending).toBe(false)
  })

  it('repeated presses during the wait are one press, and auto-answer is not doubled', async () => {
    const { waits, settleSpeech } = presses()
    const { mgr, adapter } = setup({ delayMs: 15, settleSpeech })
    mgr.start({ mode: 'live' })
    mgr.answerNow('say', 'hotkey')
    mgr.answerNow('say', 'manual')
    expect(waits).toHaveLength(1)
    expect(waits[0].hurry).toHaveBeenCalledOnce()
    expect(waits[0].cancel).not.toHaveBeenCalled()
    heard(mgr, THREADS, 0, 2000)
    waits[0].finish()
    await until(() => mgr.snap.answers.say?.status === 'done' && mgr.snap.answers.points?.status === 'done')
    expect(adapter.calls).toHaveLength(2)
  })

  it('auto-answer that already finished the phrase is not repeated either', async () => {
    const { waits, settleSpeech } = presses()
    const { mgr, adapter } = setup({ settleSpeech })
    mgr.start({ mode: 'live' })
    mgr.answerNow('say', 'hotkey')
    heard(mgr, THREADS, 0, 2000)
    await until(() => mgr.snap.answers.say?.status === 'done' && mgr.snap.answers.points?.status === 'done')
    waits[0].finish()
    await sleep(20)
    expect(adapter.calls).toHaveLength(2)
  })

  it('a press after the answer still asks for another one', async () => {
    const { mgr, adapter } = setup({ settleSpeech: quiet })
    mgr.start({ mode: 'live' })
    heard(mgr, THREADS, 0, 2000)
    await until(() => mgr.snap.answers.say?.status === 'done' && mgr.snap.answers.points?.status === 'done')
    mgr.answerNow('say', 'hotkey')
    await until(() => adapter.calls.length === 4)
  })

  it('keeps answering when the rest of the question arrives with auto-answer off', async () => {
    for (const start of ['Чем отличается процесс', 'Расскажите, чем отличается процесс от потока']) {
      const { mgr } = setup({ autoAnswer: false, delayMs: 20, settleSpeech: quiet })
      mgr.start({ mode: 'live' })
      heard(mgr, start, 0, 2000)
      mgr.answerNow('say', 'hotkey')
      await until(() => mgr.snap.answers.say?.status === 'streaming')
      heard(mgr, 'и какие бывают потоки', 1950, 4000)
      await until(() => mgr.snap.activeQuestion?.revision === 2 && mgr.snap.answers.say?.status === 'done')
      expect(mgr.snap.answers.say?.text).toBe(`answer for ${start} и какие бывают потоки`)
    }
  })

  it('without a press the rest of the question does not start an answer with auto-answer off', async () => {
    const { mgr, adapter } = setup({ autoAnswer: false, settleSpeech: quiet })
    mgr.start({ mode: 'live' })
    heard(mgr, 'Расскажите, чем отличается процесс от потока', 0, 2000)
    heard(mgr, 'Какие бывают потоки?', 2100, 4000)
    await sleep(20)
    expect(mgr.snap.activeQuestion?.revision).toBe(2)
    expect(mgr.snap.state).toBe('question_confirmed')
    expect(adapter.calls).toHaveLength(0)
  })

  it('stopping or pausing during the wait drops the press', async () => {
    for (const end of ['stop', 'panic', 'pause'] as const) {
      const { waits, settleSpeech } = presses()
      const { mgr, adapter } = setup({ autoAnswer: false, settleSpeech })
      mgr.start({ mode: 'live' })
      heard(mgr, GC, 0, 2000)
      mgr.answerNow('say', 'hotkey')
      mgr[end]()
      expect(waits[0].cancel, end).toHaveBeenCalledOnce()
      expect(mgr.snap.answerPending, end).toBe(false)
      if (end === 'pause') mgr.resume()
      waits[0].finish()
      await sleep(20)
      expect(adapter.calls, end).toHaveLength(0)
      expect(mgr.snap.state).toBe(end === 'pause' ? 'answer_ready' : 'stopped')
    }
  })

  it('a press from the old session neither blocks nor answers in the new one', async () => {
    const { waits, settleSpeech } = presses()
    const { mgr, adapter } = setup({ autoAnswer: false, settleSpeech })
    mgr.start({ mode: 'live' })
    heard(mgr, GC, 0, 2000)
    mgr.answerNow('say', 'hotkey')
    mgr.start({ mode: 'live' })
    heard(mgr, THREADS, 0, 2000)
    mgr.answerNow('say', 'hotkey')
    expect(waits).toHaveLength(2)
    waits[0].finish()
    await sleep(20)
    expect(adapter.calls).toHaveLength(0)
    waits[1].finish()
    await until(() => mgr.snap.answers.say?.status === 'done')
    expect(mgr.snap.answers.say?.text).toBe(`answer for ${THREADS}`)
  })

  it('a later action of the user replaces the waiting press', async () => {
    const actions: [string, (mgr: SessionManager) => void, number][] = [
      ['next question', (mgr) => mgr.nextQuestion(), 0],
      ['typed question', (mgr) => mgr.askTyped('Что такое индекс в базе данных?'), 2],
      ['edited question', (mgr) => mgr.editQuestion('Что такое индекс в базе данных?'), 2]
    ]
    for (const [name, act, calls] of actions) {
      const { waits, settleSpeech } = presses()
      const { mgr, adapter } = setup({ autoAnswer: false, settleSpeech })
      mgr.start({ mode: 'live' })
      heard(mgr, GC, 0, 2000)
      mgr.answerNow('say', 'hotkey')
      act(mgr)
      expect(waits[0].cancel, name).toHaveBeenCalledOnce()
      expect(mgr.snap.answerPending, name).toBe(false)
      heard(mgr, 'Мы сейчас используем микросервисную архитектуру в компании', 30_000, 32_000)
      waits[0].finish()
      await sleep(60)
      expect(adapter.calls, name).toHaveLength(calls)
    }
  })

  it('does not wait while paused', async () => {
    const { waits, settleSpeech } = presses()
    const { mgr } = setup({ autoAnswer: false, settleSpeech })
    mgr.start({ mode: 'live' })
    heard(mgr, GC, 0, 2000)
    mgr.pause()
    mgr.answerNow('say', 'hotkey')
    expect(waits).toHaveLength(0)
    await until(() => mgr.snap.answers.say?.status === 'done')
  })

  it('«more» on the active question does not wait', async () => {
    const { waits, settleSpeech } = presses()
    const { mgr } = setup({ settleSpeech })
    mgr.start({ mode: 'live' })
    heard(mgr, GC, 0, 2000)
    mgr.answerNow('deep', 'hotkey')
    expect(waits).toHaveLength(0)
    await until(() => mgr.snap.answers.deep?.status === 'done')
  })
})

describe('answer on screen while the interviewer keeps talking', () => {
  const GC = 'Как работает сборщик мусора в Java?'
  const THREADS = 'Чем отличается процесс от потока?'
  const done = (mgr: SessionManager) => mgr.snap.answers.say?.status === 'done' && mgr.snap.answers.points?.status === 'done'

  it('keeps the answer and offers the new question when auto-answer is off, however long it is read', async () => {
    let now = 1_000_000
    const { mgr } = setup({ autoAnswer: false, settleSpeech: quiet, now: () => now })
    mgr.start({ mode: 'live' })
    heard(mgr, GC, 0, 2000)
    mgr.answerNow('say', 'hotkey')
    await until(() => done(mgr))
    now += 600_000
    heard(mgr, 'Ну и вообще про память расскажите подробнее', 2500, 4000)
    heard(mgr, THREADS, 9000, 11_000)
    expect(mgr.snap.answers.say?.text).toBe(`answer for ${GC}`)
    expect(mgr.snap.activeQuestion).toMatchObject({ text: GC, revision: 1 })
    expect(mgr.snap.candidates.at(-1)).toMatchObject({ text: THREADS, held: true })
    expect(mgr.snap.state).toBe('answer_ready')
    mgr.answerNow('say', 'hotkey')
    await until(() => mgr.snap.answers.say?.text === `answer for ${THREADS}` && done(mgr))
    expect(mgr.snap.candidates).toHaveLength(0)
  })

  it('a question that is only recognized does not hold the next one', () => {
    const { mgr } = setup({ autoAnswer: false, settleSpeech: quiet })
    mgr.start({ mode: 'live' })
    heard(mgr, GC, 0, 2000)
    heard(mgr, THREADS, 9000, 11_000)
    expect(mgr.snap.activeQuestion?.text).toBe(THREADS)
    expect(mgr.snap.state).toBe('question_confirmed')
  })

  it('with auto-answer holds a new question for 20 s, then answers on its own', async () => {
    let now = 1_000_000
    const { mgr, adapter } = setup({ now: () => now })
    mgr.start({ mode: 'live' })
    heard(mgr, GC, 0, 2000)
    await until(() => done(mgr))
    now += 19_999
    heard(mgr, THREADS, 5000, 7000)
    expect(mgr.snap.activeQuestion?.text).toBe(GC)
    expect(mgr.snap.candidates).toHaveLength(1)
    expect(adapter.calls).toHaveLength(2)
    now += 1
    heard(mgr, 'Что такое индекс в базе данных?', 40_000, 42_000)
    await until(() => mgr.snap.answers.say?.text === 'answer for Что такое индекс в базе данных?')
    expect(mgr.snap.candidates).toHaveLength(0)
  })

  it('with auto-answer a new question still replaces an answer that is only streaming or failed', async () => {
    const { mgr } = setup({ delayMs: 30 })
    mgr.start({ mode: 'live' })
    heard(mgr, GC, 0, 2000)
    await until(() => !!mgr.snap.answers.say?.text)
    heard(mgr, THREADS, 9000, 11_000)
    expect(mgr.snap.activeQuestion?.text).toBe(THREADS)

    // Even when another answer was finished just before.
    await until(() => done(mgr))
    mgr.askTyped('Расскажите подробно про индексы в базе данных')
    await until(() => !!mgr.snap.answers.say?.text)
    expect(mgr.snap.answers.say?.status).toBe('streaming')
    heard(mgr, GC, 60_000, 62_000)
    expect(mgr.snap.activeQuestion?.text).toBe(GC)

    const failing = setup({ failLocal: true })
    failing.mgr.start({ mode: 'live' })
    heard(failing.mgr, GC, 0, 2000)
    await until(() => failing.mgr.snap.answers.say?.status === 'error')
    heard(failing.mgr, THREADS, 9000, 11_000)
    expect(failing.mgr.snap.activeQuestion?.text).toBe(THREADS)
  })

  it('a partial heard while reading gives the state back to the answer', async () => {
    const { mgr } = setup()
    const id = mgr.start({ mode: 'live' })
    heard(mgr, GC, 0, 2000)
    await until(() => done(mgr))
    mgr.onSegment({ sessionId: id, segmentId: 'p', source: 'remote', startMs: 5000, endMs: 6000, text: 'Чем отличается', isFinal: false, lang: null })
    expect(mgr.snap.state).toBe('partial_transcript')
    heard(mgr, THREADS, 5000, 7000)
    expect(mgr.snap.state).toBe('answer_ready')
  })

  it('the next question and a new session start without a hold', async () => {
    for (const reset of [(m: SessionManager) => m.nextQuestion(), (m: SessionManager) => void m.start({ mode: 'live' })]) {
      const { mgr } = setup({ autoAnswer: false, settleSpeech: quiet })
      mgr.start({ mode: 'live' })
      heard(mgr, GC, 0, 2000)
      mgr.answerNow('say', 'hotkey')
      await until(() => done(mgr))
      reset(mgr)
      heard(mgr, THREADS, 9000, 11_000)
      expect(mgr.snap.activeQuestion?.text).toBe(THREADS)
    }
  })

  it('a typed question replaces the answer at once', async () => {
    const { mgr } = setup()
    mgr.start({ mode: 'practice' })
    mgr.askTyped(GC)
    await until(() => done(mgr))
    mgr.askTyped(THREADS)
    expect(mgr.snap.activeQuestion?.text).toBe(THREADS)
  })
})

describe('SessionManager', () => {
  it('typed question yields say + points and settles in answer_ready', async () => {
    const { mgr } = setup()
    mgr.start({ mode: 'practice' })
    mgr.askTyped('Что такое индекс в базе данных?')
    await until(() => mgr.snap.answers.say?.status === 'done' && mgr.snap.answers.points?.status === 'done')
    expect(mgr.snap.answers.say?.text).toBe('answer for Что такое индекс в базе данных?')
    expect(mgr.snap.answers.points?.text).toContain('point for')
    expect(mgr.snap.state).toBe('answer_ready')
  })

  it('cloud model without cloud consent is blocked before any request', async () => {
    const { mgr, adapter } = setup({ local: false, cloudConsent: false })
    mgr.start({ mode: 'practice' })
    mgr.askTyped('Почему вы ушли с прошлой работы?')
    await until(() => mgr.snap.answers.say?.status === 'blocked')
    expect(adapter.calls).toHaveLength(0)
  })

  it('a newer question replaces the streaming answer; old text never shows up', async () => {
    const { mgr } = setup({ delayMs: 15 })
    mgr.start({ mode: 'practice' })
    mgr.askTyped('Первый вопрос про очереди сообщений?')
    await until(() => !!mgr.snap.answers.say?.text)
    mgr.askTyped('Второй вопрос про индексы в PostgreSQL?')
    await until(() => mgr.snap.answers.say?.status === 'done' && mgr.snap.answers.points?.status === 'done')
    expect(mgr.snap.answers.say?.text).toContain('Второй')
    expect(mgr.snap.answers.say?.text).not.toContain('Первый')
    expect(mgr.snap.activeQuestion?.text).toContain('Второй')
    expect(mgr.snap.state).toBe('answer_ready')
  })

  it('fallback never goes to the cloud without cloud consent', async () => {
    const { mgr, cloud } = setup({ failLocal: true, cloudConsent: false })
    mgr.start({ mode: 'practice' })
    mgr.askTyped('Расскажите о себе?')
    await until(() => mgr.snap.answers.say?.status === 'error')
    expect(cloud.calls).toHaveLength(0)
    expect(mgr.snap.state).toBe('error')
  })

  it('fallback to the cloud is used when consent is given', async () => {
    const { mgr, cloud } = setup({ failLocal: true, cloudConsent: true })
    mgr.start({ mode: 'practice' })
    mgr.askTyped('Расскажите о себе?')
    await until(() => mgr.snap.answers.say?.status === 'done')
    expect(cloud.calls.length).toBeGreaterThan(0)
    expect(mgr.snap.answers.say?.text).toBe('cloud answer')
  })

  it('offline mode blocks a cloud model even when it is reached through loopback', async () => {
    const { mgr, adapter } = setup({ local: false, cloudConsent: true, offline: true })
    mgr.start({ mode: 'practice' })
    mgr.askTyped('Что такое CAP-теорема?')
    await until(() => mgr.snap.answers.say?.status === 'blocked')
    expect(mgr.snap.answers.say?.error?.code).toBe('offline_blocked')
    expect(adapter.calls).toHaveLength(0)
  })

  it('a blocked answer does not leave the UI in generating', async () => {
    const { mgr } = setup({ local: false, cloudConsent: false })
    mgr.start({ mode: 'practice' })
    mgr.askTyped('Почему вы ушли с прошлой работы?')
    await until(() => mgr.snap.answers.say?.status === 'blocked')
    expect(mgr.snap.state).not.toBe('generating')
  })

  it('in a call my own partial speech never shows as the overlay question; the interlocutor s does', () => {
    const { mgr } = setup()
    const id = mgr.start({ mode: 'live' })
    const partial = (source: 'user' | 'remote', text: string) =>
      mgr.onSegment({ sessionId: id, segmentId: `s-${source}`, source, startMs: 0, endMs: 1000, text, isFinal: false, lang: null })
    partial('user', 'это я проговариваю вопрос вслух')
    expect(mgr.snap.partial.user).toBeUndefined()
    partial('remote', 'расскажите про CAP теорему')
    expect(mgr.snap.partial.remote).toBe('расскажите про CAP теорему')
  })

  it('in practice mode my own partial is shown (I read questions aloud)', () => {
    const { mgr } = setup()
    const id = mgr.start({ mode: 'practice' })
    mgr.onSegment({ sessionId: id, segmentId: 'u', source: 'user', startMs: 0, endMs: 1000, text: 'что такое транзакция', isFinal: false, lang: null })
    expect(mgr.snap.partial.user).toBe('что такое транзакция')
  })

  it('continues a previous session: its transcript is restored into the new session', () => {
    const { mgr, db } = setup({ history: true })
    const id = mgr.start({ mode: 'live' })
    mgr.onSegment({
      sessionId: id,
      segmentId: 's1',
      source: 'remote',
      startMs: 1000,
      endMs: 3000,
      text: 'что такое транзакция в базе данных',
      isFinal: true,
      lang: 'ru'
    })
    mgr.stop()

    const r = db.lastResumable()
    expect(r).not.toBeNull()
    expect(r!.id).toBe(id)
    expect(r!.segments).toBe(1)

    const newId = mgr.continuePrevious(db.sessionSegments(r!.id), r!.mode)
    expect(newId).not.toBe(id)
    expect(mgr.snap.sessionId).toBe(newId)
    expect(mgr.snap.segments.some((s) => s.text.includes('транзакция'))).toBe(true)
    // the restored transcript is rebased to just-before-now so it lands in a new question's context window
    expect(mgr.snap.segments[mgr.snap.segments.length - 1].endMs).toBeLessThanOrEqual(0)
  })

  it('rapid re-asking with default concurrency never blocks the newest question', async () => {
    const { mgr } = setup({ delayMs: 10 })
    mgr.start({ mode: 'practice' })
    for (const q of ['Вопрос один про кэш?', 'Вопрос два про очереди?', 'Вопрос три про индексы?', 'Вопрос четыре про шардирование?']) {
      mgr.askTyped(q)
      await until(() => !!mgr.snap.answers.say?.text)
    }
    await until(() => mgr.snap.answers.say?.status === 'done' && mgr.snap.answers.points?.status === 'done')
    expect(mgr.snap.answers.say?.text).toContain('четыре')
    expect(mgr.snap.state).toBe('answer_ready')
  })
})

describe('status texts after a language switch', () => {
  afterEach(() => setLang('en'))

  it('translate mic, system and overlay again, including values that are keys', () => {
    setLang('uk')
    const { mgr } = setup()
    mgr.setStatus('mic', msgStatus('warn', '{why} — переподключаюсь…', { why: 'устройство отключено' }))
    mgr.setStatus('system', msgStatus('ok', 'Sonar Chat (playback)'))
    mgr.setStatus('overlay', msgStatus('ok', 'компактный'))
    expect(mgr.snap.status.mic.label).toBe('пристрій від’єднано — перепідключаюся…')
    setLang('en')
    mgr.retranslateStatuses()
    expect(mgr.snap.status.mic.label).toBe('device disconnected — reconnecting…')
    expect(mgr.snap.status.system.label).toBe('Sonar Chat (playback)')
    expect(mgr.snap.status.overlay.label).toBe('compact')
    expect(mgr.snap.status.asr.label).toBe('off')
    setLang('zh')
    mgr.retranslateStatuses()
    expect(mgr.snap.status.overlay.label).toBe(t('компактный'))
    expect(mgr.snap.status.overlay.label).not.toBe('compact')
  })
})
