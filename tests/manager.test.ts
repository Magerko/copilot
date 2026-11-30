import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLang, t, tMsg, UI_LANGS } from '@shared/i18n'
import { LOOPBACK_REASON, SYSTEM_FALLBACK, SYSTEM_FALLBACK_NOTICE } from '@shared/loopback'
import type { ChatRequest, Profile, ProviderConfig, Settings, Source, StreamChunk } from '@shared/types'
import { fallbackNotifier } from '../src/main/audioNotice'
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
    public delayMs = 2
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
  timeoutMs?: number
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
    timeoutMs: opts.timeoutMs ?? 5000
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
  return { mgr, adapter, cloud, db, settings }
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
const quiet = (): SpeechWait => ({ done: Promise.resolve(false), hurry: () => {}, cancel: () => {} })

/** The phrase being spoken is cut short. */
const cutShort = (): SpeechWait => ({ ...quiet(), done: Promise.resolve(true) })

/** Each press waits until the test lets it through. */
function presses() {
  const waits: {
    sources: Source[]
    finish: () => void
    fail: () => void
    hurry: ReturnType<typeof vi.fn<() => void>>
    cancel: ReturnType<typeof vi.fn<() => void>>
  }[] = []
  const settleSpeech = (sources: Source[]): SpeechWait => {
    const hurry = vi.fn<() => void>()
    const cancel = vi.fn<() => void>()
    const done = new Promise<boolean>((resolve, reject) =>
      waits.push({ sources, finish: () => resolve(true), fail: () => reject(new Error('settle')), hurry, cancel })
    )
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

  it('a press with nothing to answer neither replaces nor clears the notice of somebody else', async () => {
    const { mgr } = setup({ settleSpeech: quiet })
    const none = t('Пока нечего отвечать — вопрос не распознан')
    const press = async () => {
      mgr.answerNow('say', 'hotkey')
      await sleep(5)
    }
    mgr.start({ mode: 'live' })
    mgr.notice('Весь звук Windows')
    // No such candidate: ignored without a word of my own.
    mgr.confirmCandidate('nope')
    expect(mgr.snap.notice).toBe('Весь звук Windows')
    await press()
    await press()
    expect(mgr.snap.notice).toBe(`${none} Весь звук Windows`)
    mgr.confirmCandidate('nope')
    expect(mgr.snap.notice).toBe('Весь звук Windows')
    mgr.notice(null)
    await press()
    expect(mgr.snap.notice).toBe(none)
    mgr.confirmCandidate('nope')
    expect(mgr.snap.notice).toBeNull()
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
      const { mgr } = setup({ autoAnswer: false, delayMs: 20, settleSpeech: cutShort })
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
    await until(() => mgr.snap.answers.say?.text === `answer for ${THREADS}`)
    expect(mgr.snap.candidates).toMatchObject([{ text: 'Что такое индекс в базе данных?' }])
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

describe('a question held while the answer is read, with auto-answer', () => {
  const GC = 'Как работает сборщик мусора в Java?'
  const THREADS = 'Чем отличается процесс от потока?'
  const INDEX = 'Что такое индекс в базе данных?'
  const HOLD = 20_000
  const tick = (ms: number) => vi.advanceTimersByTimeAsync(ms)

  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  /** GC is answered and being read, THREADS has been heard at 5–7 s of the session and waits. */
  async function waiting(opts: SetupOpts = {}) {
    const s = setup({ delayMs: 1, settleSpeech: quiet, ...opts })
    s.mgr.settingsChanged()
    const id = s.mgr.start({ mode: 'live' })
    heard(s.mgr, GC, 0, 2000)
    if (opts.autoAnswer === false) s.mgr.answerNow('say', 'hotkey')
    await tick(100)
    expect(s.mgr.snap.answers.points?.status).toBe('done')
    heard(s.mgr, THREADS, 5000, 7000)
    expect(s.mgr.snap.candidates).toMatchObject([{ text: THREADS, held: true }])
    const partial = (text: string, startMs: number, segmentId = `p${startMs}`, source: Source = 'remote') =>
      s.mgr.onSegment({ sessionId: id, segmentId, source, startMs, endMs: startMs + 1000, text, isFinal: false, lang: null })
    return { ...s, partial, active: () => s.mgr.snap.activeQuestion?.text, said: () => s.mgr.snap.answers.say?.text }
  }

  it('is answered once when the reading time is over', async () => {
    const { mgr, adapter, active, said } = await waiting()
    const id = mgr.snap.candidates[0].questionId
    await tick(HOLD - 200)
    expect(active()).toBe(GC)
    await tick(300)
    expect(mgr.snap.activeQuestion).toMatchObject({ questionId: id, text: THREADS, trigger: 'auto' })
    expect(said()).toBe(`answer for ${THREADS}`)
    expect(mgr.snap.candidates).toHaveLength(0)
    await tick(10 * HOLD)
    expect(adapter.calls).toHaveLength(4)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('those that wait are answered in turn, each read for its own time, with the rest of the last one', async () => {
    const { mgr, adapter, said } = await waiting()
    heard(mgr, INDEX, 12_000, 13_000)
    heard(mgr, 'и когда он только мешает', 14_000, 15_000)
    await tick(HOLD)
    expect(said()).toBe(`answer for ${THREADS}`)
    expect(mgr.snap.candidates).toMatchObject([{ text: `${INDEX} и когда он только мешает`, held: true }])
    await tick(HOLD - 500)
    expect(said()).toBe(`answer for ${THREADS}`)
    await tick(1000)
    expect(said()).toBe(`answer for ${INDEX} и когда он только мешает`)
    expect(mgr.snap.candidates).toHaveLength(0)
    await tick(10 * HOLD)
    expect(adapter.calls).toHaveLength(6)
  })

  it('the snapshot names them in the order they will be answered in, and none after the session', async () => {
    const { mgr, active } = await waiting()
    heard(mgr, INDEX, 12_000, 13_000)
    const [first, last] = mgr.snap.candidates
    expect(mgr.snap.waiting).toEqual([first.questionId, last.questionId])
    await tick(HOLD + 200)
    expect(active()).toBe(first.text)
    expect(mgr.snap.waiting).toEqual([last.questionId])
    mgr.stop()
    expect(mgr.snap.waiting).toEqual([])
  })

  it('a question heard while the next one is being answered takes its place at the end', async () => {
    const { mgr, adapter, said, active } = await waiting()
    heard(mgr, INDEX, 12_000, 13_000)
    adapter.delayMs = 500
    await tick(HOLD)
    expect([active(), mgr.snap.answers.say?.status]).toEqual([THREADS, 'streaming'])
    const last = 'Где вы храните секреты приложения?'
    heard(mgr, last, 21_000, 23_000)
    expect(active()).toBe(THREADS)
    expect(mgr.snap.candidates.map((c) => c.text)).toEqual([INDEX, last])
    await tick(10_000)
    expect(said()).toBe(`answer for ${THREADS}`)
    await tick(HOLD)
    expect(active()).toBe(INDEX)
    await tick(HOLD + 10_000)
    expect(active()).toBe(last)
    await tick(10 * HOLD)
    expect(adapter.calls).toHaveLength(8)
  })

  it('the key answers the latest and drops the ones before it, a dismissed one gives way to the next', async () => {
    const key = await waiting()
    heard(key.mgr, INDEX, 12_000, 13_000)
    key.mgr.answerNow('say', 'hotkey')
    await tick(100)
    expect(key.said()).toBe(`answer for ${INDEX}`)
    expect(key.mgr.snap.candidates).toHaveLength(0)

    const no = await waiting()
    heard(no.mgr, INDEX, 12_000, 13_000)
    no.mgr.dismissCandidate(no.mgr.snap.candidates[0].questionId)
    await tick(10 * HOLD)
    expect(no.active()).toBe(INDEX)
    expect(no.adapter.calls).toHaveLength(4)
  })

  it('however many questions come, no more than one is answered per reading time', async () => {
    const { adapter, mgr } = await waiting()
    const before = adapter.calls.length
    for (let i = 0; i < 24; i++) {
      await tick(5000)
      heard(
        mgr,
        `${'Что такое зачем нужен как устроен'.split(' ')[i % 3]} ${'абвгдежзиклм'[i % 12].repeat(6)}${i} в вашем проекте?`,
        12_000 + i * 5000,
        14_000 + i * 5000
      )
      expect(mgr.snap.candidates.length).toBeLessThanOrEqual(3)
    }
    // Two minutes: say and points of one question per 20 s.
    expect(adapter.calls.length - before).toBeLessThanOrEqual(12)
  })

  it('waits for the end of a phrase that continues it, and for that only', async () => {
    const a = await waiting()
    a.partial('и ещё расскажите', 9000)
    await tick(HOLD + 3000)
    expect(a.active()).toBe(GC)
    // The same phrase, clipped: its partial starts later than it did.
    a.partial('…про корутины в этом же контексте', 14_000, 'p9000')
    await tick(3000)
    expect(a.active()).toBe(GC)
    heard(a.mgr, 'и про корутины в этом же контексте', 9000, 27_000)
    await tick(100)
    expect(a.said()).toBe(`answer for ${THREADS} и про корутины в этом же контексте`)
    expect(a.adapter.calls).toHaveLength(4)

    const late = await waiting()
    late.partial('У нас вообще большая команда', 16_000)
    await tick(HOLD)
    expect(late.active()).toBe(THREADS)

    const followUp = await waiting()
    followUp.partial('А почему именно так', 16_000)
    await tick(HOLD)
    expect(followUp.active()).toBe(GC)
  })

  it('a continuing phrase that brings no text, or never ends, does not lose the question', async () => {
    const empty = await waiting()
    empty.partial('и', 9000)
    await tick(HOLD + 1000)
    expect(empty.active()).toBe(GC)
    heard(empty.mgr, '', 9000, 11_000)
    await tick(100)
    expect(empty.active()).toBe(THREADS)

    const lost = await waiting()
    lost.partial('и', 9000)
    await tick(43_000)
    expect(lost.active()).toBe(GC)
    await tick(1100)
    expect(lost.active()).toBe(THREADS)
  })

  it('the second half of an answered question is answered with the first, the answer on screen stays until then', async () => {
    for (const autoAnswer of [true, false]) {
      const { mgr, adapter, settings } = setup({ delayMs: 1, settleSpeech: quiet, autoAnswer })
      mgr.start({ mode: 'live' })
      mgr.settingsChanged()
      heard(mgr, GC, 0, 2000)
      if (!autoAnswer) mgr.answerNow('say', 'hotkey')
      await tick(100)
      heard(mgr, 'и про поколения объектов в куче', 4000, 6000)
      expect(mgr.snap.answers.say?.text).toBe(`answer for ${GC}`)
      await tick(HOLD - 200)
      expect(mgr.snap.activeQuestion?.text).toBe(GC)
      await tick(10 * HOLD)
      expect(adapter.calls).toHaveLength(autoAnswer ? 4 : 2)
      if (!settings.autoAnswer) mgr.answerNow('say', 'hotkey')
      await tick(100)
      expect(mgr.snap.answers.say?.text).toBe(`answer for ${GC} и про поколения объектов в куче`)
      expect(adapter.calls).toHaveLength(4)
    }
  })

  it('with auto-answer off only the key answers it', async () => {
    const { mgr, adapter, active, said } = await waiting({ autoAnswer: false })
    await tick(10 * HOLD)
    expect(active()).toBe(GC)
    expect(adapter.calls).toHaveLength(2)
    mgr.answerNow('say', 'hotkey')
    await tick(100)
    expect(said()).toBe(`answer for ${THREADS}`)
  })

  it('switching auto-answer off takes it back, switching on gives the time to read', async () => {
    const { mgr, settings, active } = await waiting()
    settings.autoAnswer = false
    mgr.settingsChanged()
    expect(vi.getTimerCount()).toBe(0)
    await tick(10 * HOLD)
    expect(active()).toBe(GC)
    settings.autoAnswer = true
    mgr.settingsChanged()
    await tick(HOLD - 100)
    // Any other setting changes nothing.
    mgr.settingsChanged()
    expect(active()).toBe(GC)
    await tick(200)
    expect(active()).toBe(THREADS)
  })

  it('a switched-off setting wins even if nothing has told about it', async () => {
    const { settings, active } = await waiting()
    settings.autoAnswer = false
    await tick(2 * HOLD)
    expect(active()).toBe(GC)
  })

  it('stays silent on pause, and after it the rest of the reading time goes on', async () => {
    const { mgr, active, partial } = await waiting()
    await tick(10_000)
    partial('и ещё', 9000)
    mgr.pause()
    expect(vi.getTimerCount()).toBe(0)
    await tick(10 * HOLD)
    mgr.pause()
    expect(active()).toBe(GC)
    mgr.resume()
    await tick(HOLD - 10_200)
    mgr.resume()
    expect(active()).toBe(GC)
    await tick(300)
    expect(active()).toBe(THREADS)
  })

  it('a phrase that the pause cut off is not waited for after it', async () => {
    const { mgr, active, partial } = await waiting()
    partial('и ещё', 9000)
    mgr.pause()
    await tick(1000)
    mgr.resume()
    await tick(HOLD + 100)
    expect(active()).toBe(THREADS)
  })

  it('an answer that came on pause gets all of its time after it', async () => {
    const { mgr, active } = await waiting()
    mgr.pause()
    await tick(10 * HOLD)
    mgr.editQuestion(INDEX)
    await tick(100)
    await tick(HOLD)
    mgr.resume()
    await tick(HOLD - 100)
    expect(active()).toBe(INDEX)
    await tick(200)
    expect(active()).toBe(THREADS)
  })

  it('is dropped by stop, a new session, «next question» and dismissal', async () => {
    const ends: Record<string, (m: SessionManager) => unknown> = {
      stop: (m) => m.stop(),
      panic: (m) => m.panic(),
      start: (m) => m.start({ mode: 'live' }),
      next: (m) => m.nextQuestion(),
      dismiss: (m) => m.dismissCandidate(m.snap.candidates[0].questionId)
    }
    for (const [name, end] of Object.entries(ends)) {
      const { mgr, adapter } = await waiting()
      end(mgr)
      expect(vi.getTimerCount(), name).toBe(0)
      await tick(10 * HOLD)
      expect(adapter.calls, name).toHaveLength(2)
    }
  })

  it('is not answered again after the user had it answered or asked something else', async () => {
    const acts: Record<string, (m: SessionManager) => unknown> = {
      key: (m) => m.answerNow('say', 'hotkey'),
      button: (m) => m.confirmCandidate(m.snap.candidates[0].questionId),
      typed: (m) => m.askTyped(INDEX),
      screen: (m) => m.screen(null, 'text', 'explain', false, 'ts')
    }
    for (const [name, act] of Object.entries(acts)) {
      const { mgr, adapter } = await waiting()
      act(mgr)
      await tick(100)
      const calls = adapter.calls.length
      await tick(10 * HOLD)
      expect(adapter.calls.length, name).toBe(calls)
      expect(mgr.snap.candidates, name).toHaveLength(0)
    }
  })

  it('an answer asked again or explained gets its own reading time', async () => {
    const acts: Record<string, (m: SessionManager) => unknown> = {
      edit: (m) => m.editQuestion(INDEX),
      deep: (m) => m.answerNow('deep', 'manual')
    }
    for (const [name, act] of Object.entries(acts)) {
      const { mgr, active } = await waiting()
      await tick(15_000)
      act(mgr)
      const before = active()
      await tick(HOLD - 500)
      expect(active(), name).toBe(before)
      await tick(1000)
      expect(active(), name).toBe(THREADS)
    }
  })

  it('does not interrupt an answer that is being written', async () => {
    const { mgr, adapter, active } = await waiting()
    await tick(HOLD - 300)
    adapter.delayMs = 300
    mgr.answerNow('deep', 'manual')
    await tick(1000)
    expect(mgr.snap.answers.deep?.status).toBe('streaming')
    expect(active()).toBe(GC)
    await tick(HOLD + 2000)
    expect(active()).toBe(THREADS)
  })

  it('when the answer it waited behind fails, it gets its turn after the same time', async () => {
    const { mgr, adapter, active } = await waiting()
    const stream = adapter.stream
    adapter.stream = async function* () {
      yield* []
      throw new TypeError('fetch failed')
    }
    mgr.editQuestion(INDEX)
    expect(active()).toBe(INDEX)
    for (let ms = 0; ms < 8000 && mgr.snap.answers.say?.status === 'streaming'; ms += 5) await tick(5)
    expect(mgr.snap.answers.say?.status).toBe('error')
    adapter.stream = stream
    await tick(HOLD - 100)
    expect(active()).toBe(INDEX)
    await tick(200)
    expect(active()).toBe(THREADS)
  })

  it('a press that waits for the phrase comes first', async () => {
    const { waits, settleSpeech } = presses()
    const { mgr, adapter, active, said } = await waiting({ settleSpeech })
    await tick(HOLD - 200)
    mgr.answerNow('say', 'hotkey')
    await tick(1000)
    expect(active()).toBe(GC)
    heard(mgr, INDEX, 22_000, 24_000)
    waits[0].finish()
    await tick(100)
    expect(said()).toBe(`answer for ${INDEX}`)
    expect(adapter.calls).toHaveLength(4)
  })

  it('a possible question is never answered by itself', async () => {
    const { mgr, active } = await waiting()
    mgr.dismissCandidate(mgr.snap.candidates[0].questionId)
    heard(mgr, 'почему', 12_000, 13_000)
    await tick(10 * HOLD)
    expect(active()).toBe(GC)
  })
})

describe('requests while the interviewer goes on talking', () => {
  const GC = 'Как работает сборщик мусора в Java?'
  const phrase = (i: number) => `И вот в нашем проекте мы используем много разных сервисов ${'абвгдежзик'[i % 10].repeat(5)}${i}`
  const tick = (ms: number) => vi.advanceTimersByTimeAsync(ms)

  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  /** 30 phrases of 4 s with pauses of 0.5 s after GC, on the same clock as the answers. */
  async function talk(opts: SetupOpts & { broken?: boolean; press: boolean; firstTokenMs?: number; from?: number }) {
    const s = setup({ settleSpeech: quiet, ...opts })
    let calls = 0
    const stream = s.adapter.stream.bind(s.adapter)
    s.adapter.stream = async function* (req, signal) {
      calls++
      if (opts.broken) throw Object.assign(new Error('HTTP 401'), { status: 401 })
      await sleep(opts.firstTokenMs ?? 500)
      yield* stream(req, signal)
    }
    s.mgr.start({ mode: 'live' })
    s.mgr.settingsChanged()
    heard(s.mgr, GC, 0, 2000)
    if (opts.press) s.mgr.answerNow('say', 'hotkey')
    await tick(0)
    const first = calls
    for (let i = 0; i < 30; i++) {
      const start = (opts.from ?? 2500) + i * 4500
      await tick(4500)
      heard(s.mgr, phrase(i), start, start + 4000)
      await tick(0)
    }
    return { ...s, first, calls: () => calls }
  }

  it('a press is answered once, whatever is said next: broken provider', async () => {
    const { mgr, calls } = await talk({ autoAnswer: false, press: true, broken: true })
    // say and points of the press itself
    expect(calls()).toBe(2)
    expect(mgr.snap.answers.say?.status).toBe('error')
    expect(mgr.snap.activeQuestion).toMatchObject({ text: GC, revision: 1 })
    expect(mgr.snap.candidates[0]).toMatchObject({ held: true })
    expect(mgr.snap.candidates[0].text.startsWith(`${GC} ${phrase(0)}`)).toBe(true)
  })

  it('a press is answered once, whatever is said next: slow model', async () => {
    const { mgr, calls } = await talk({ autoAnswer: false, press: true, firstTokenMs: 60_000 })
    expect(calls()).toBeLessThanOrEqual(3)
    expect(mgr.snap.activeQuestion).toMatchObject({ text: GC, revision: 1 })
  })

  it('a new question does not replace the asked one before its first word', async () => {
    for (const [said, waits] of [
      ['Чем отличается процесс от потока?', 'Чем отличается процесс от потока?'],
      ['А почему именно так?', `${GC} → А почему именно так?`]
    ]) {
      const s = setup({ settleSpeech: quiet, autoAnswer: false, delayMs: 3000 })
      s.mgr.start({ mode: 'live' })
      heard(s.mgr, GC, 0, 2000)
      s.mgr.answerNow('say', 'hotkey')
      await tick(1000)
      heard(s.mgr, said, 9000, 11_000)
      await tick(60_000)
      expect(s.mgr.snap.answers.say).toMatchObject({ status: 'done', text: `answer for ${GC}`, revision: 1 })
      expect(s.mgr.snap.candidates).toMatchObject([{ text: waits, held: true }])
    }
  })

  it('the tail of a cut phrase is answered once more, and only once', async () => {
    const { mgr, calls } = await talk({ autoAnswer: false, press: true, firstTokenMs: 4600, from: 1900, settleSpeech: cutShort })
    expect(mgr.snap.activeQuestion).toMatchObject({ text: `${GC} ${phrase(0)}`, revision: 2 })
    expect(calls()).toBe(3)
    expect(mgr.snap.answers.points?.status).toBe('done')
  })

  it('the tail of a phrase whose answer failed does not ask again by itself', async () => {
    const { mgr, calls } = await talk({ autoAnswer: false, press: true, broken: true, from: 1900, settleSpeech: cutShort })
    expect(calls()).toBe(2)
    expect(mgr.snap.answers.say?.status).toBe('error')
    mgr.answerNow('say', 'hotkey')
    await tick(100)
    expect(calls()).toBe(4)
  })

  it('the tail of a cut phrase is not lost, whatever the pause, the model, the mode and auto-answer', async () => {
    const Q = 'Расскажите, когда вы используете блокировки,'
    const TAIL = 'в базе данных.'
    for (const mode of ['live', 'practice'] as const)
      for (const autoAnswer of [true, false])
        for (const model of ['fast', 'slow'] as const)
          for (const gap of [0, 250, 400, 800, 1500, 2500]) {
            const label = [mode, autoAnswer ? 'auto' : 'key', model, gap].join(' ')
            const { mgr, adapter } = setup({ autoAnswer, settleSpeech: cutShort, delayMs: model === 'fast' ? 20 : 3000 })
            const source: Source = mode === 'live' ? 'remote' : 'user'
            mgr.start({ mode })
            mgr.settingsChanged()
            heard(mgr, Q, 0, 2000, source)
            mgr.answerNow('say', 'hotkey')
            await tick(gap + 1500)
            expect(mgr.snap.answers.say?.status, label).toBe(model === 'fast' ? 'done' : 'streaming')
            const before = adapter.calls.length
            heard(mgr, TAIL, 2000 + gap, 3500 + gap, source)
            await tick(0)
            if (gap === 2500) {
              // Not a tail: a continuation as without a press, and nothing more is asked by the key alone.
              if (!autoAnswer) expect([mgr.snap.activeQuestion?.revision, adapter.calls.length], label).toEqual([1, before])
              mgr.stop()
              continue
            }
            if (model === 'fast') {
              expect(mgr.snap.answers.say?.text, label).toBe(`answer for ${Q}`)
              expect(mgr.snap.candidates, label).toMatchObject([{ text: `${Q} ${TAIL}`, held: true }])
              expect(adapter.calls.length, label).toBe(before)
              if (!autoAnswer) mgr.answerNow('say', 'hotkey')
            } else {
              expect(mgr.snap.activeQuestion, label).toMatchObject({ text: `${Q} ${TAIL}`, revision: 2 })
            }
            await tick(60_000)
            expect(mgr.snap.answers.say, label).toMatchObject({ status: 'done', text: `answer for ${Q} ${TAIL}` })
            // One more answer at most: say and points.
            expect(adapter.calls.length - before, label).toBe(2)
            mgr.stop()
          }
  })

  it('a new question right behind a cut phrase waits beside the answer', async () => {
    const NEW = 'Чем отличается процесс от потока?'
    for (const autoAnswer of [true, false])
      for (const delayMs of [20, 1000]) {
        const { mgr, adapter } = setup({ autoAnswer, settleSpeech: cutShort, delayMs })
        mgr.start({ mode: 'live' })
        mgr.settingsChanged()
        heard(mgr, GC, 0, 2000)
        mgr.answerNow('say', 'hotkey')
        await tick(1500)
        heard(mgr, NEW, 2400, 4000)
        expect(mgr.snap.candidates).toMatchObject([{ text: NEW, held: true }])
        await tick(15_000)
        expect(mgr.snap.answers.say).toMatchObject({ status: 'done', text: `answer for ${GC}` })
        await tick(60_000)
        expect(mgr.snap.activeQuestion?.text).toBe(autoAnswer ? NEW : GC)
        expect(adapter.calls).toHaveLength(autoAnswer ? 4 : 2)
        mgr.stop()
      }
  })

  it('without a press nothing is asked', async () => {
    const { calls, mgr } = await talk({ autoAnswer: false, press: false })
    expect(calls()).toBe(0)
    expect(mgr.snap.candidates).toHaveLength(0)
  })

  it('auto-answer does not run away either', async () => {
    // Three minutes of talk, every phrase of which continues the previous one.
    const broken = await talk({ press: false, broken: true })
    const slow = await talk({ press: false, firstTokenMs: 20_000 })
    const fast = await talk({ press: false })
    await tick(300_000)
    // Three restarts at most, and then no more than one answer per reading time while the question may still grow.
    for (const s of [broken, slow, fast]) expect(s.calls()).toBeLessThanOrEqual(10)
  })
})

describe('answer-now pressed while the model is stuck', () => {
  const GC = 'Как работает сборщик мусора в Java?'
  const tick = (ms: number) => vi.advanceTimersByTimeAsync(ms)

  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  /** Those of the requests that `hang` never give a character. */
  async function stuck(hang: (nth: number) => boolean, opts: SetupOpts = {}) {
    const s = setup({ autoAnswer: false, settleSpeech: quiet, local: false, cloudConsent: true, timeoutMs: 30_000, ...opts })
    const stream = s.adapter.stream.bind(s.adapter)
    const calls: { aborted: boolean }[] = []
    const open = new Set<AbortSignal>()
    let most = 0
    s.adapter.stream = async function* (req, signal) {
      const call = { aborted: false }
      calls.push(call)
      open.add(signal)
      most = Math.max(most, [...open].filter((x) => !x.aborted).length)
      try {
        if (!hang(calls.length)) {
          yield* stream(req, signal)
          return
        }
        await new Promise<void>((_, reject) =>
          signal.addEventListener('abort', () => {
            call.aborted = true
            reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))
          })
        )
      } finally {
        open.delete(signal)
      }
    }
    s.mgr.start({ mode: 'live' })
    heard(s.mgr, GC, 0, 2000)
    s.mgr.answerNow('say', 'hotkey')
    await tick(0)
    const press = async () => {
      s.mgr.answerNow('say', 'hotkey')
      await tick(0)
    }
    return { ...s, calls, press, most: () => most }
  }

  it('asks again and drops the stuck stream', async () => {
    const { mgr, calls, press, most } = await stuck((n) => n === 1)
    await tick(9900)
    await press()
    expect(calls).toHaveLength(1)
    await tick(200)
    await press()
    expect(calls[0].aborted).toBe(true)
    expect(mgr.snap.state).toBe('generating')
    await tick(1000)
    expect(mgr.snap.answers.say).toMatchObject({ status: 'done', text: `answer for ${GC}` })
    expect(mgr.snap.answers.points?.status).toBe('done')
    expect(mgr.snap.state).toBe('answer_ready')
    expect(calls).toHaveLength(3)
    expect(most()).toBeLessThanOrEqual(2)
  })

  it('however often it is pressed, a stuck model gets one request in 10 s and never two at a time', async () => {
    const { mgr, calls, press, most } = await stuck(() => true)
    for (let ms = 0; ms < 60_000; ms += 200) {
      await press()
      await tick(200)
    }
    // Retries of the provider timeout included.
    expect(calls.length).toBeLessThanOrEqual(7)
    expect(most()).toBe(1)
    expect(mgr.snap.answers.say?.status).toBe('streaming')
  })

  it('a stream that has given a character is never dropped, a local one gets twice the time', async () => {
    const writing = await stuck(() => false, { delayMs: 12_000 })
    await tick(13_000)
    expect(writing.mgr.snap.answers.say).toMatchObject({ status: 'streaming', text: 'answer ' })
    await writing.press()
    await tick(180_000)
    expect(writing.mgr.snap.answers.say).toMatchObject({ status: 'done', text: `answer for ${GC}` })
    expect(writing.calls).toHaveLength(2)

    const local = await stuck((n) => n === 1, { local: true })
    await tick(15_000)
    await local.press()
    expect(local.calls).toHaveLength(1)
    await tick(5100)
    await local.press()
    expect(local.calls[0].aborted).toBe(true)
  })

  it('is judged by its own stream, not by another one', async () => {
    const { mgr, calls } = await stuck((n) => n > 1)
    await tick(12_000)
    expect(mgr.snap.answers).toMatchObject({ say: { status: 'done' }, points: { status: 'streaming' } })
    mgr.answerNow('deep', 'manual')
    await tick(1000)
    mgr.answerNow('deep', 'manual')
    await tick(0)
    expect(calls).toHaveLength(3)
  })

  it('«more» that is stuck is asked again as well', async () => {
    const { mgr, calls } = await stuck((n) => n === 3)
    await tick(1000)
    expect(mgr.snap.answers.points?.status).toBe('done')
    for (const ms of [5000, 5100, 1000]) {
      mgr.answerNow('deep', 'manual')
      await tick(ms)
    }
    expect(mgr.snap.answers.deep?.status).toBe('done')
    expect(calls.map((c) => c.aborted)).toEqual([false, false, true, false])
    expect(mgr.snap.answers.say?.status).toBe('done')
  })
})

describe('answer-now pressed again', () => {
  const GC = 'Как работает сборщик мусора в Java?'
  const setupAsked = (opts: SetupOpts = {}) => {
    const s = setup({ autoAnswer: false, settleSpeech: quiet, delayMs: 20, ...opts })
    s.mgr.start({ mode: 'live' })
    heard(s.mgr, GC, 0, 2000)
    return s
  }
  const done = (m: SessionManager) => m.snap.answers.say?.status === 'done' && m.snap.answers.points?.status === 'done'

  it('while the answer is being written keeps it and asks for nothing more', async () => {
    const { mgr, adapter } = setupAsked()
    for (let i = 0; i < 6; i++) {
      mgr.answerNow('say', 'hotkey')
      await sleep(10)
    }
    const { answerId } = mgr.snap.answers.say!
    expect(mgr.snap.answers.say?.status).toBe('streaming')
    await until(() => done(mgr))
    expect(mgr.snap.answers.say).toMatchObject({ answerId, text: `answer for ${GC}` })
    expect(adapter.calls).toHaveLength(2)
    expect(mgr.snap.state).toBe('answer_ready')
  })

  it('when only the points are still being written asks for both anew, and nothing is blocked', async () => {
    const { mgr, adapter } = setupAsked()
    const slow = adapter.stream.bind(adapter)
    adapter.stream = async function* (req, signal) {
      for await (const c of slow(req, signal)) {
        if (req.maxTokens > 300) await sleep(40)
        yield c
      }
    }
    mgr.answerNow('say', 'hotkey')
    await until(() => mgr.snap.answers.say?.status === 'done')
    expect(mgr.snap.answers.points?.status).toBe('streaming')
    const { answerId } = mgr.snap.answers.say!
    mgr.answerNow('say', 'hotkey')
    await until(() => done(mgr))
    expect(mgr.snap.answers.say?.answerId).not.toBe(answerId)
    expect(adapter.calls).toHaveLength(4)
  })

  it('after a finished or a failed answer asks again', async () => {
    const ok = setupAsked()
    ok.mgr.answerNow('say', 'hotkey')
    await until(() => done(ok.mgr))
    ok.mgr.answerNow('say', 'hotkey')
    await until(() => ok.adapter.calls.length === 4 && done(ok.mgr))

    const bad = setupAsked()
    const stream = bad.adapter.stream
    bad.adapter.stream = async function* () {
      yield* []
      throw Object.assign(new Error('HTTP 401'), { status: 401 })
    }
    bad.mgr.answerNow('say', 'hotkey')
    await until(() => bad.mgr.snap.answers.say?.status === 'error')
    bad.adapter.stream = stream
    bad.mgr.answerNow('say', 'hotkey')
    await until(() => done(bad.mgr))
  })

  it('«more» while it is being written is not doubled either', async () => {
    const { mgr, adapter } = setupAsked()
    mgr.answerNow('say', 'hotkey')
    await until(() => mgr.snap.answers.say?.status === 'done')
    expect(mgr.snap.answers.points?.status).toBe('streaming')
    for (let i = 0; i < 4; i++) mgr.answerNow('deep', 'manual')
    await until(() => mgr.snap.answers.deep?.status === 'done' && done(mgr))
    expect(adapter.calls).toHaveLength(3)
  })
})

describe('the warning about all Windows audio beside ordinary notices', () => {
  const why = LOOPBACK_REASON.helper_failed
  const fallback = { source: 'remote', state: 'warn', k: SYSTEM_FALLBACK, v: { why } }
  const warning = (reason: string = why) => tMsg(SYSTEM_FALLBACK_NOTICE, { why: reason })

  beforeEach(() => setLang('ru'))
  afterEach(() => setLang('en'))

  function live(opts: SetupOpts = {}) {
    const s = setup({ settleSpeech: quiet, ...opts })
    const status = fallbackNotifier(s.mgr)
    s.mgr.start({ mode: 'live' })
    return { ...s, status }
  }

  it('outlives every notice that comes and goes', () => {
    const { mgr, status } = live()
    mgr.notice('Снимок не отправлен')
    status(fallback)
    expect(mgr.snap.notice).toBe(`Снимок не отправлен ${warning()}`)
    mgr.notice('Распознавание не успевает')
    expect(mgr.snap.notice).toBe(`Распознавание не успевает ${warning()}`)
    mgr.notice(null)
    expect(mgr.snap.notice).toBe(warning())
    status({ ...fallback, v: { why: LOOPBACK_REASON.helper_missing } })
    expect(mgr.snap.notice).toBe(warning(LOOPBACK_REASON.helper_missing))
    mgr.notice('Снимок не отправлен')
    status({ source: 'remote', state: 'ok', k: 'Sonar Chat' })
    expect(mgr.snap.notice).toBe('Снимок не отправлен')
  })

  it('outlives the switch to the fallback model and the press with nothing to answer', async () => {
    const { mgr, status } = live({ failLocal: true, cloudConsent: true })
    status(fallback)
    mgr.answerNow('say', 'hotkey')
    await sleep(5)
    expect(mgr.snap.notice).toBe(`${t('Пока нечего отвечать — вопрос не распознан')} ${warning()}`)
    mgr.askTyped('Как работает сборщик мусора в Java?')
    await until(() => !!mgr.snap.notice?.includes('Переключено на'), 5000)
    expect(mgr.snap.notice?.endsWith(warning())).toBe(true)
  })

  it('speaks the language the interface is switched to', () => {
    const { mgr, status } = live()
    status(fallback)
    mgr.notice('x')
    setLang('en')
    mgr.retranslateStatuses()
    expect(mgr.snap.notice).toBe(`x ${warning()}`)
    expect(mgr.snap.notice).toContain('ALL Windows audio')
  })

  it('ends with its session, the ordinary notice stays', () => {
    const { mgr, status } = live()
    status(fallback)
    mgr.notice('x')
    mgr.stop()
    expect(mgr.snap.notice).toBe('x')
    mgr.start({ mode: 'live' })
    expect(mgr.snap.notice).toBeNull()
    mgr.notice('y')
    expect(mgr.snap.notice).toBe('y')
  })

  it('a notice written past the manager is kept when a warning comes', () => {
    const { mgr, status } = live()
    mgr.snap.notice = 'Прошлая сессия завершилась аварийно'
    status(fallback)
    expect(mgr.snap.notice).toBe(`Прошлая сессия завершилась аварийно ${warning()}`)
  })
})

describe('an answer that ends on pause', () => {
  const done = (mgr: SessionManager) => mgr.snap.answers.say?.status === 'done' && mgr.snap.answers.points?.status === 'done'

  it('leaves the session paused, whether it began before the pause or on it', async () => {
    const { mgr } = setup({ delayMs: 10, settleSpeech: quiet })
    mgr.start({ mode: 'live' })
    heard(mgr, 'Как работает сборщик мусора в Java?', 0, 2000)
    await until(() => !!mgr.snap.answers.say?.text)
    mgr.pause()
    await until(() => done(mgr))
    expect(mgr.snap.state).toBe('paused')

    mgr.answerNow('say', 'hotkey')
    expect(mgr.snap.state).toBe('generating')
    await until(() => done(mgr))
    expect(mgr.snap.state).toBe('paused')
    mgr.resume()
    expect(mgr.snap.state).toBe('answer_ready')
  })

  it('that fails leaves it paused too, and the error stays on screen', async () => {
    const { mgr } = setup({ local: false, cloudConsent: false, settleSpeech: quiet })
    mgr.start({ mode: 'live' })
    mgr.pause()
    mgr.askTyped('Что такое индекс в базе данных?')
    await until(() => mgr.snap.answers.say?.status === 'blocked')
    expect(mgr.snap.state).toBe('paused')
    expect(mgr.snap.answers.say?.error).toBeTruthy()
  })
})

describe('stop while an answer is being written', () => {
  it('leaves the session stopped', async () => {
    for (const end of ['stop', 'panic'] as const) {
      const { mgr } = setup({ delayMs: 20 })
      mgr.start({ mode: 'live' })
      heard(mgr, 'Как работает сборщик мусора в Java?', 0, 2000)
      await until(() => !!mgr.snap.answers.say?.text)
      mgr[end]()
      expect(mgr.snap.state).toBe('stopped')
      await sleep(100)
      expect(mgr.snap.state).toBe('stopped')
      expect(mgr.snap.answers.say?.status).toBe('cancelled')
    }
  })

  it('does not touch the state of the next session', async () => {
    const { mgr } = setup({ delayMs: 20 })
    mgr.start({ mode: 'live' })
    heard(mgr, 'Как работает сборщик мусора в Java?', 0, 2000)
    await until(() => !!mgr.snap.answers.say?.text)
    mgr.start({ mode: 'live' })
    await sleep(100)
    expect(mgr.snap.state).toBe('listening')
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

  it('an empty answer is an error that says so, and it is still paid for', async () => {
    const { mgr, adapter, db } = setup()
    const paid = vi.spyOn(db, 'addUsage')
    adapter.stream = async function* () {
      yield { type: 'text', text: ' ' }
      yield { type: 'usage', inputTokens: 10, outputTokens: 220 }
    }
    mgr.start({ mode: 'practice' })
    mgr.askTyped('Что такое индекс в базе данных?')
    await until(() => mgr.snap.answers.say?.status === 'error' && mgr.snap.answers.points?.status === 'error')
    expect(mgr.snap.answers.say?.error?.message).toBe(t('Модель вернула пустой ответ'))
    expect(mgr.snap.state).toBe('error')
    expect(paid).toHaveBeenCalledTimes(2)
    expect(paid.mock.calls[0].slice(4, 6)).toEqual([10, 220])
  })

  it('a missing cloud consent is named as such, not as a feature the model lacks', async () => {
    const { mgr } = setup({ local: false, cloudConsent: false })
    mgr.start({ mode: 'practice' })
    const seen = UI_LANGS.map((l) => {
      setLang(l)
      mgr.askTyped(`Почему вы ушли с прошлой работы, ${l}?`)
      return mgr.snap.answers.say?.error
    })
    setLang('ru')
    expect(seen.map((e) => e?.message)).toContain('Отправка в облако не разрешена')
    expect(new Set(seen.map((e) => `${e?.message} — ${e?.detail}`)).size).toBe(4)
    for (const l of UI_LANGS) {
      setLang(l)
      for (const e of seen) expect(e?.message).not.toBe(t('Функция не поддерживается моделью'))
    }
    setLang('en')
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

describe('SessionManager stop listeners', () => {
  it('run on stop, on panic and when start() replaces a running session, but not for a stop with no session', () => {
    const { mgr } = setup()
    const cb = vi.fn()
    mgr.onStop(cb)
    mgr.stop()
    expect(cb).not.toHaveBeenCalled()
    mgr.start({ mode: 'live' })
    mgr.stop()
    expect(cb).toHaveBeenCalledTimes(1)
    mgr.start({ mode: 'live' })
    mgr.panic()
    expect(cb).toHaveBeenCalledTimes(2)
    mgr.start({ mode: 'live' })
    mgr.start({ mode: 'live' })
    expect(cb).toHaveBeenCalledTimes(3)
  })

  it('continuePrevious leaves its own notice and drops the warning of the session it replaced', () => {
    const { mgr } = setup()
    mgr.onStop(() => {
      if (mgr.snap.notice === 'warning') mgr.notice(null)
    })
    mgr.start({ mode: 'live' })
    mgr.notice('warning')
    mgr.continuePrevious([], 'live')
    expect(mgr.snap.notice).toBe(t('Продолжена прошлая сессия — контекст восстановлен.'))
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
