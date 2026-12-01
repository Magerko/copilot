import { afterEach, describe, expect, it, vi } from 'vitest'
import { t } from '../src/shared/i18n'
import type { AsrConfig, AsrManagerOptions } from '../src/main/asr/manager'

// A fake whisper-server: start() resolves when the test says so (or at once with autoStart); every instance is recorded.
// Like the real one, it is "running" from spawn on but answers only once start() has resolved.
const servers: FakeSidecar[] = []
let autoStart = false
// Which requests never answer (until aborted); the warm-up is the only request of exactly 16000 samples.
let hangs: (pcm: Int16Array) => boolean = () => false
const isWarmup = (pcm: Int16Array) => pcm.length === 16000
class FakeSidecar {
  stopped = false
  spawned = false
  started = false
  crashed = false
  private release!: () => void
  readonly ready = new Promise<void>((r) => (this.release = r))
  constructor(readonly opts: { modelPath: string; onExit?: (code: number | null) => void }) {
    servers.push(this)
  }
  get running() {
    return this.spawned && !this.stopped && !this.crashed
  }
  get recentOutput() {
    return []
  }
  async start() {
    this.spawned = true
    if (!autoStart) await this.ready
    this.started = true
  }
  finishStart() {
    this.release()
  }
  crash(code = -1073741819) {
    this.crashed = true
    this.opts.onExit?.(code)
  }
  stop() {
    this.stopped = true
  }
  readonly requests: Int16Array[] = []
  async transcribe(pcm: Int16Array, _lang: string, _prompt: string, signal?: AbortSignal) {
    if (!this.running || !this.started) throw new Error('fetch failed')
    this.requests.push(pcm)
    if (hangs(pcm)) await new Promise((_, reject) => signal?.addEventListener('abort', () => reject(new Error('aborted'))))
    return { text: 'привіт', lang: 'uk', ms: 5, noSpeech: 0, avgLogprob: 0 }
  }
}

vi.mock('../src/main/asr/whisper', async (orig) => ({ ...(await orig<object>()), WhisperSidecar: FakeSidecar }))

const { AsrManager, MAX_BACKLOG_MS, requestTimeoutMs } = await import('../src/main/asr/manager')

const CFG: AsrConfig = { backend: 'cpu', model: 'small', language: 'uk', vocabulary: [], threads: 8 }

function setup(opts: AsrManagerOptions = {}, silero?: { speechSeconds(pcm: Int16Array): Promise<number> }) {
  servers.length = 0
  const assets = { serverPath: () => '/bin/whisper-server', hasModel: () => true, modelPath: (m: string) => `/models/${m}.bin` }
  const ev = { status: () => {}, segment: vi.fn(), log: vi.fn(), notice: vi.fn() }
  const mgr = new AsrManager(assets as never, (() => Promise.reject(new Error('no net'))) as never, CFG, ev, silero as never, opts)
  return { mgr, ev }
}

const job = (final = true) => ({ sessionId: 's', utteranceId: 'u', source: 'remote' as const, pcm: new Int16Array(1600), startMs: 0, endMs: 100, final })

afterEach(() => {
  autoStart = false
  hangs = () => false
  vi.useRealTimers()
})

describe('AsrManager start races', () => {
  it('two ensure() calls at once start only one server', async () => {
    const { mgr } = setup()
    const a = mgr.ensure()
    const b = mgr.ensure()
    expect(servers).toHaveLength(1)
    servers[0].finishStart()
    expect(await a).toBe(true)
    expect(await b).toBe(true)
  })

  it('switching the model while a server starts stops the old one and starts the new model', async () => {
    const { mgr } = setup()
    void mgr.ensure()
    await Promise.resolve()
    mgr.setConfig({ ...CFG, model: 'turbo' })
    servers[0].finishStart()
    await vi.waitFor(() => expect(servers).toHaveLength(2))
    servers[1].finishStart()
    await vi.waitFor(() => expect(servers[1].running).toBe(true))
    expect(servers[0].stopped).toBe(true)
    expect(servers[1].opts.modelPath).toBe('/models/turbo.bin')
    expect(mgr.status.error).toBeNull()
  })
})

describe('AsrManager crash restarts', () => {
  async function crashAndRestart(n: number) {
    servers.at(-1)!.crash()
    await vi.advanceTimersByTimeAsync(1000)
    expect(servers).toHaveLength(n)
  }

  it('gives up after three crashes in a row', async () => {
    vi.useFakeTimers()
    autoStart = true
    const { mgr } = setup()
    await mgr.ensure()
    await crashAndRestart(2)
    await crashAndRestart(3)
    await crashAndRestart(4)
    servers.at(-1)!.crash()
    await vi.advanceTimersByTimeAsync(5000)
    expect(servers).toHaveLength(4)
  })

  it('starts the crash budget over after a minute of stable work', async () => {
    vi.useFakeTimers()
    autoStart = true
    const { mgr } = setup()
    await mgr.ensure()
    await crashAndRestart(2)
    await crashAndRestart(3)
    await crashAndRestart(4)
    await vi.advanceTimersByTimeAsync(61_000)
    // A month-long app session must not lose auto-restart because of three crashes long ago.
    await crashAndRestart(5)
  })
})

describe('AsrManager idle stop', () => {
  it('stops the server after the idle time when nothing holds it', async () => {
    vi.useFakeTimers()
    autoStart = true
    const { mgr, ev } = setup({ idleStopMs: 180_000, inUse: () => false })
    await mgr.ensure()
    await vi.advanceTimersByTimeAsync(179_000)
    expect(servers[0].stopped).toBe(false)
    await vi.advanceTimersByTimeAsync(2_000)
    expect(servers[0].stopped).toBe(true)
    expect(mgr.status.running).toBe(false)
    expect(mgr.status.error).toBeNull()
    expect(ev.log).toHaveBeenCalledWith('asr_idle_stop', { idleMs: 180_000 })
  })

  it('keeps the server while a session holds it', async () => {
    vi.useFakeTimers()
    autoStart = true
    let active = true
    setup({ idleStopMs: 180_000, inUse: () => active }).mgr.ensure()
    await vi.advanceTimersByTimeAsync(600_000)
    expect(servers[0].stopped).toBe(false)
    active = false
    await vi.advanceTimersByTimeAsync(181_000)
    expect(servers[0].stopped).toBe(true)
  })

  it('restarts transparently for the next utterance', async () => {
    vi.useFakeTimers()
    autoStart = true
    const { mgr, ev } = setup({ idleStopMs: 1000, inUse: () => false })
    await mgr.ensure()
    await vi.advanceTimersByTimeAsync(1500)
    expect(servers[0].stopped).toBe(true)
    mgr.push(job())
    await vi.advanceTimersByTimeAsync(10)
    expect(servers).toHaveLength(2)
    expect(ev.segment).toHaveBeenCalledWith(expect.objectContaining({ text: 'привіт', isFinal: true }))
  })

  it('marks the text of a windowed partial with a leading ellipsis', async () => {
    autoStart = true
    const { mgr, ev } = setup()
    mgr.push({ ...job(false), clipped: true })
    await vi.waitFor(() => expect(ev.segment).toHaveBeenCalledWith(expect.objectContaining({ text: '…привіт', isFinal: false })))
    mgr.push({ ...job(true), clipped: true })
    await vi.waitFor(() => expect(ev.segment).toHaveBeenCalledWith(expect.objectContaining({ text: 'привіт', isFinal: true })))
  })

  it('an intentional stop is not counted as a crash', async () => {
    vi.useFakeTimers()
    autoStart = true
    const { mgr, ev } = setup()
    await mgr.ensure()
    mgr.stop()
    await vi.advanceTimersByTimeAsync(5000)
    expect(servers).toHaveLength(1)
    expect(ev.log).not.toHaveBeenCalledWith('asr_exit', expect.anything())
  })
})

describe('AsrManager request timeout', () => {
  it('kills a server that does not answer and restarts it', async () => {
    vi.useFakeTimers()
    autoStart = true
    hangs = (pcm) => !isWarmup(pcm) && servers.length === 1
    const { mgr, ev } = setup()
    mgr.push(job())
    await vi.advanceTimersByTimeAsync(requestTimeoutMs(100) - 100)
    expect(servers[0].stopped).toBe(false)
    await vi.advanceTimersByTimeAsync(200)
    expect(servers[0].stopped).toBe(true)
    expect(ev.log).toHaveBeenCalledWith('asr_timeout', expect.objectContaining({ timeoutMs: requestTimeoutMs(100) }))
    expect(ev.segment).toHaveBeenCalledWith(expect.objectContaining({ text: '', isFinal: true }))
    expect(servers).toHaveLength(2)
    mgr.push({ ...job(), utteranceId: 'next' })
    await vi.advanceTimersByTimeAsync(10)
    expect(ev.segment).toHaveBeenCalledWith(expect.objectContaining({ segmentId: 'next', text: 'привіт' }))
    expect(mgr.status.error).toBeNull()
  })

  it('treats a hung warm-up as a hung server; the waiting job goes to the new one', async () => {
    vi.useFakeTimers()
    autoStart = true
    hangs = (pcm) => isWarmup(pcm) && servers.length === 1
    const { mgr, ev } = setup()
    mgr.push(job())
    await vi.advanceTimersByTimeAsync(89_000)
    expect(ev.segment).not.toHaveBeenCalled()
    // the job waits for the warm-up instead of queueing behind it inside the server
    expect(servers[0].requests).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(2_000)
    expect(servers[0].stopped).toBe(true)
    expect(ev.segment).toHaveBeenCalledWith(expect.objectContaining({ text: 'привіт', isFinal: true }))
    expect(servers[1].requests).toHaveLength(2)
  })
})

describe('AsrManager backlog cap', () => {
  const clip = (id: string, final = true) => ({ ...job(final), utteranceId: id, pcm: new Int16Array(160_000) }) // 10 s

  it('drops the oldest finals once more than a minute of audio waits, and says so', async () => {
    vi.useFakeTimers()
    autoStart = true
    hangs = (pcm) => !isWarmup(pcm) && servers.length === 1 && pcm.length === 1600
    const { mgr, ev } = setup()
    mgr.push(job()) // in flight and stuck, so everything after it queues up
    await vi.advanceTimersByTimeAsync(10)
    for (const id of ['a', 'b', 'c', 'd', 'e', 'f']) mgr.push(clip(id))
    mgr.push(clip('p', false)) // partials never count towards the backlog
    expect(ev.notice).not.toHaveBeenCalled()
    mgr.push(clip('g'))
    expect(ev.segment).toHaveBeenCalledWith(expect.objectContaining({ segmentId: 'a', text: '', isFinal: true }))
    expect(ev.log).toHaveBeenCalledWith('asr_backlog_drop', expect.objectContaining({ dropped: 1, total: 1, backlogMs: MAX_BACKLOG_MS }))
    expect(ev.notice).toHaveBeenCalledTimes(1)
    expect(ev.notice.mock.calls[0][0]).toContain('1')

    await vi.advanceTimersByTimeAsync(requestTimeoutMs(100) + 1000)
    const done = ev.segment.mock.calls.map(([s]) => s).filter((s) => s.isFinal && s.text)
    expect(done.map((s) => s.segmentId)).toEqual(['b', 'c', 'd', 'e', 'f', 'g'])
  })

  it('starts counting skipped phrases over with a new session', async () => {
    vi.useFakeTimers()
    autoStart = true
    hangs = (pcm) => !isWarmup(pcm)
    const { mgr, ev } = setup()
    mgr.push(job())
    await vi.advanceTimersByTimeAsync(10)
    for (const id of ['a', 'b', 'c', 'd', 'e', 'f', 'g']) mgr.push(clip(id))
    mgr.resetSession()
    for (const id of ['h', 'i', 'j', 'k', 'l', 'm', 'n']) mgr.push(clip(id))
    expect(ev.log).toHaveBeenLastCalledWith('asr_backlog_drop', expect.objectContaining({ dropped: 1, total: 1 }))
  })
})

describe('AsrManager.settled', () => {
  const clip = (id: string, over: object = {}) => ({ ...job(), utteranceId: id, ...over })
  const watch = (p: Promise<void>) => {
    const state = { done: false }
    void p.then(() => (state.done = true))
    return state
  }

  it('is immediate when no final waits: partials do not hold it up', async () => {
    const { mgr } = setup()
    await mgr.settled(['remote'])
    mgr.push(clip('p', { final: false }))
    await mgr.settled(['remote'])
  })

  it('waits for the finals received so far and resolves after they are emitted', async () => {
    const { mgr, ev } = setup()
    mgr.push(clip('a'))
    mgr.push(clip('b'))
    const order: string[] = []
    ev.segment.mockImplementation((s) => order.push(s.segmentId))
    const p = mgr.settled(['remote']).then(() => order.push('settled'))
    await new Promise((r) => setTimeout(r, 20))
    expect(order).toEqual([])
    servers[0].finishStart()
    await p
    expect(order).toEqual(['a', 'b', 'settled'])
  })

  it('later finals and the other source do not hold it up', async () => {
    autoStart = true
    hangs = (pcm) => !isWarmup(pcm) && pcm.length !== 1600
    const { mgr } = setup()
    mgr.push(clip('a'))
    const waiting = mgr.settled(['remote'])
    mgr.push(clip('later', { pcm: new Int16Array(3200) }))
    await waiting
    await mgr.settled(['user'])
    expect(watch(mgr.settled(['remote'])).done).toBe(false)
    mgr.stop()
  })

  it('a stopped recognizer or a new session releases the wait for queued phrases', async () => {
    for (const end of ['stop', 'resetSession'] as const) {
      autoStart = true
      hangs = (pcm) => !isWarmup(pcm)
      const { mgr } = setup()
      mgr.push(clip('stuck', { source: 'user' }))
      mgr.push(clip('queued'))
      const w = watch(mgr.settled(['remote']))
      await new Promise((r) => setTimeout(r, 10))
      expect(w.done).toBe(false)
      mgr[end]()
      await new Promise((r) => setTimeout(r, 0))
      expect(w.done).toBe(true)
      mgr.stop()
    }
  })

  it('a phrase dropped from the backlog releases the wait', async () => {
    autoStart = true
    hangs = (pcm) => !isWarmup(pcm)
    const { mgr } = setup()
    mgr.push(clip('stuck', { source: 'user' }))
    await new Promise((r) => setTimeout(r, 10))
    mgr.push(clip('old', { pcm: new Int16Array(160_000) }))
    const w = watch(mgr.settled(['remote']))
    for (const id of ['a', 'b', 'c', 'd', 'e', 'f']) mgr.push(clip(id, { pcm: new Int16Array(160_000) }))
    await new Promise((r) => setTimeout(r, 0))
    expect(w.done).toBe(true)
    mgr.stop()
  })
})

describe('AsrManager jobs during a start', () => {
  it('a job that arrives while the server is still loading waits for it', async () => {
    const { mgr, ev } = setup()
    void mgr.ensure()
    mgr.push(job())
    await new Promise((r) => setTimeout(r, 20))
    expect(ev.segment).not.toHaveBeenCalled()
    servers[0].finishStart()
    await vi.waitFor(() => expect(ev.segment).toHaveBeenCalledWith(expect.objectContaining({ text: 'привіт', isFinal: true })))
    expect(servers).toHaveLength(1)
  })
})

describe('AsrManager after a stop', () => {
  // The speech check answers when the test says so.
  function gate() {
    const checks: { answer: (seconds: number) => void }[] = []
    return { checks, speechSeconds: () => new Promise<number>((answer) => checks.push({ answer })) }
  }
  const settle = () => new Promise((r) => setTimeout(r, 20))

  for (const final of [true, false])
    it(`a ${final ? 'phrase' : 'partial'} in the speech check does not bring the server back`, async () => {
      autoStart = true
      const silero = gate()
      const { mgr, ev } = setup({}, silero)
      mgr.push(job(final))
      await vi.waitFor(() => expect(silero.checks).toHaveLength(1))
      mgr.stop()
      silero.checks[0].answer(1)
      await settle()
      expect(servers).toHaveLength(1)
      expect(servers[0].stopped).toBe(true)
      expect(mgr.status.running).toBe(false)
      expect(ev.segment.mock.calls.map(([x]) => [x.text, x.isFinal])).toEqual(final ? [['', true]] : [])
      await mgr.settled(['remote'])
      expect(ev.log).not.toHaveBeenCalled()
    })

  it('the next session starts one server and hears only its own phrases', async () => {
    autoStart = true
    const silero = gate()
    const { mgr, ev } = setup({}, silero)
    mgr.push({ ...job(), utteranceId: 'old' })
    await vi.waitFor(() => expect(silero.checks).toHaveLength(1))
    mgr.stop()
    mgr.resetSession()
    expect(await mgr.ensure()).toBe(true)
    mgr.push({ ...job(), sessionId: 's2', utteranceId: 'new' })
    silero.checks[0].answer(1)
    await vi.waitFor(() => expect(silero.checks).toHaveLength(2))
    silero.checks[1].answer(1)
    await vi.waitFor(() => expect(ev.segment).toHaveBeenCalledWith(expect.objectContaining({ segmentId: 'new', text: 'привіт' })))
    expect(ev.segment).not.toHaveBeenCalledWith(expect.objectContaining({ segmentId: 'old', text: 'привіт' }))
    expect(servers.map((x) => x.stopped)).toEqual([true, false])
  })

  it('neither does a phrase that waits for the server to start', async () => {
    const { mgr, ev } = setup()
    mgr.push(job())
    await settle()
    mgr.stop()
    servers[0].finishStart()
    await settle()
    expect(servers.map((x) => x.stopped)).toEqual([true])
    expect(ev.segment).toHaveBeenCalledWith(expect.objectContaining({ text: '', isFinal: true }))
  })

  it('nor one that waits for the warm-up, which fails with the server', async () => {
    autoStart = true
    let fail = () => {}
    const warmup = vi.spyOn(FakeSidecar.prototype, 'transcribe').mockImplementation(() => new Promise((_, reject) => (fail = () => reject(new Error('fetch failed')))))
    const { mgr, ev } = setup()
    mgr.push(job())
    await settle()
    expect(warmup).toHaveBeenCalledTimes(1)
    mgr.stop()
    fail()
    await settle()
    warmup.mockRestore()
    expect(servers.map((x) => x.stopped)).toEqual([true])
    expect(ev.segment).toHaveBeenCalledWith(expect.objectContaining({ text: '', isFinal: true }))
  })

  it('the restart of a crashed server is called off', async () => {
    vi.useFakeTimers()
    autoStart = true
    const { mgr } = setup()
    await mgr.ensure()
    servers[0].crash()
    await vi.advanceTimersByTimeAsync(500)
    mgr.stop()
    await vi.advanceTimersByTimeAsync(5000)
    expect(servers).toHaveLength(1)
    expect(await mgr.ensure()).toBe(true)
    expect(servers).toHaveLength(2)
  })

  it('a switch of the model is no stop: the phrase in the speech check goes to the new server', async () => {
    autoStart = true
    const silero = gate()
    const { mgr, ev } = setup({}, silero)
    mgr.push(job())
    await vi.waitFor(() => expect(silero.checks).toHaveLength(1))
    mgr.setConfig({ ...CFG, model: 'turbo' })
    silero.checks[0].answer(1)
    await vi.waitFor(() => expect(ev.segment).toHaveBeenCalledWith(expect.objectContaining({ text: 'привіт', isFinal: true })))
    expect(servers.map((x) => x.stopped)).toEqual([true, false])
  })

  it('nothing starts the server once the app is quitting', async () => {
    autoStart = true
    const silero = gate()
    const { mgr, ev } = setup({}, silero)
    mgr.push(job())
    await vi.waitFor(() => expect(silero.checks).toHaveLength(1))
    mgr.dispose()
    silero.checks[0].answer(1)
    expect(await mgr.ensure()).toBe(false)
    mgr.setConfig({ ...CFG, model: 'turbo' })
    mgr.push({ ...job(), utteranceId: 'late' })
    await settle()
    expect(servers.map((x) => x.stopped)).toEqual([true])
    expect(ev.segment.mock.calls.map(([x]) => x.text)).toEqual(['', ''])
  })
})

describe('AsrManager when the connection to the server is lost', () => {
  const broken = (code?: string, syscall?: string) => Object.assign(new TypeError('fetch failed'), { cause: { code, syscall } })
  const settle = (ms = 450) => new Promise((r) => setTimeout(r, ms))
  const finals = (ev: ReturnType<typeof setup>['ev']) => ev.segment.mock.calls.map(([s]) => s).filter((s) => s.isFinal).map((s) => s.text)
  const logged = (ev: ReturnType<typeof setup>['ev'], kind: string) => ev.log.mock.calls.filter(([k]) => k === kind).map(([, d]) => d)
  const requests = () => servers.flatMap((s) => s.requests).filter((pcm) => !isWarmup(pcm)).length

  // The requests of phrases fail with these in turn; what comes after them is answered.
  function failing(errors: (Error | (() => Error))[]) {
    const real = FakeSidecar.prototype.transcribe
    vi.spyOn(FakeSidecar.prototype, 'transcribe').mockImplementation(async function (this: FakeSidecar, pcm, ...rest) {
      const e = isWarmup(pcm) ? undefined : errors.shift()
      if (!e) return real.call(this, pcm, ...rest)
      this.requests.push(pcm)
      throw typeof e === 'function' ? e() : e
    })
  }
  afterEach(() => void vi.restoreAllMocks())

  it.each([
    ['ECONNREFUSED', 'connect'],
    ['ECONNRESET', 'read'],
    ['ECONNABORTED', 'write'],
    ['EPIPE', 'write'],
    ['ETIMEDOUT', 'connect'],
    ['UND_ERR_SOCKET', undefined]
  ])('%s: sends the phrase once more and shows it once', async (code, syscall) => {
    autoStart = true
    failing([broken(code, syscall)])
    const { mgr, ev } = setup()
    mgr.push(job())
    await mgr.settled(['remote'])
    await settle(20)
    expect(finals(ev)).toEqual(['привіт'])
    expect(requests()).toBe(2)
    expect(servers).toHaveLength(1)
    expect(logged(ev, 'asr_retry')).toEqual([{ message: 'fetch failed', code }])
    expect(logged(ev, 'asr_error')).toEqual([])
    expect(ev.notice).not.toHaveBeenCalled()
  })

  it('gives up after the second time and tells the user', async () => {
    autoStart = true
    failing([broken('ECONNRESET'), broken('ECONNREFUSED')])
    const { mgr, ev } = setup()
    mgr.push(job())
    await mgr.settled(['remote'])
    await settle(20)
    expect(finals(ev)).toEqual([''])
    expect(requests()).toBe(2)
    expect(logged(ev, 'asr_error')).toEqual([{ message: 'fetch failed', code: 'ECONNREFUSED' }])
    expect(logged(ev, 'asr_lost')).toEqual([{ total: 1, audioMs: 100 }])
    expect(ev.notice.mock.calls).toEqual([[t('Сбой распознавания, потеряно фраз: {n}. Вопрос можно ввести вручную.', { n: 1 })]])
    mgr.push({ ...job(), utteranceId: 'next' })
    await mgr.settled(['remote'])
    expect(finals(ev)).toEqual(['', 'привіт'])
  })

  it('counts what was lost in this session', async () => {
    autoStart = true
    failing([new Error('whisper HTTP 500'), new Error('whisper HTTP 500'), new Error('whisper HTTP 500')])
    const { mgr, ev } = setup()
    for (const id of ['a', 'b']) mgr.push({ ...job(), utteranceId: id })
    await mgr.settled(['remote'])
    mgr.resetSession()
    mgr.push({ ...job(), utteranceId: 'c' })
    await mgr.settled(['remote'])
    await settle(20)
    expect(logged(ev, 'asr_lost').map((d) => d.total)).toEqual([1, 2, 1])
    // Not lost connections, so each was tried once.
    expect(requests()).toBe(3)
  })

  it('does not repeat a request that took too long, and tells the user', async () => {
    vi.useFakeTimers()
    autoStart = true
    hangs = (pcm) => !isWarmup(pcm)
    const { mgr, ev } = setup()
    mgr.push(job())
    await vi.advanceTimersByTimeAsync(requestTimeoutMs(100) + 5000)
    expect(requests()).toBe(1)
    expect(logged(ev, 'asr_retry')).toEqual([])
    expect(finals(ev)).toEqual([''])
    expect(ev.notice).toHaveBeenCalledTimes(1)
  })

  it('does not repeat a partial or make a notice of it', async () => {
    autoStart = true
    failing([broken('ECONNRESET')])
    const { mgr, ev } = setup()
    mgr.push(job(false))
    await settle()
    expect(requests()).toBe(1)
    expect(ev.segment).not.toHaveBeenCalled()
    expect(ev.notice).not.toHaveBeenCalled()
  })

  it('sends the phrase to the new server when the old one has crashed, and starts only one', async () => {
    autoStart = true
    failing([
      () => {
        // The exit arrives after the connection has broken off.
        const sc = servers[0]
        setTimeout(() => sc.crash(), 50)
        return broken('ECONNRESET', 'read')
      }
    ])
    const { mgr, ev } = setup()
    mgr.push(job())
    await mgr.settled(['remote'])
    expect(finals(ev)).toEqual(['привіт'])
    await settle(1200)
    expect(servers).toHaveLength(2)
    expect(servers[1].requests.filter((pcm) => !isWarmup(pcm))).toHaveLength(1)
    expect(mgr.status.error).toBeNull()
  })

  it('is not repeated and not reported after a stop', async () => {
    for (const end of ['stop', 'dispose'] as const) {
      autoStart = true
      failing([broken('ECONNRESET')])
      const { mgr, ev } = setup()
      mgr.push(job())
      await vi.waitFor(() => expect(logged(ev, 'asr_retry')).toHaveLength(1))
      mgr[end]()
      await settle()
      expect(requests()).toBe(1)
      expect(servers.map((s) => s.stopped)).toEqual([true])
      expect(finals(ev)).toEqual([''])
      expect(logged(ev, 'asr_error')).toEqual([])
      expect(ev.notice).not.toHaveBeenCalled()
      vi.restoreAllMocks()
    }
  })

  it('a stop that breaks the connection off is no failure', async () => {
    autoStart = true
    let fail = () => {}
    const { mgr, ev } = setup()
    await mgr.ensure()
    await settle(20)
    vi.spyOn(FakeSidecar.prototype, 'transcribe').mockImplementation(() => new Promise((_, reject) => (fail = () => reject(broken('ECONNRESET')))))
    mgr.push(job())
    await settle(20)
    mgr.stop()
    fail()
    await settle()
    expect(servers).toHaveLength(1)
    expect(finals(ev)).toEqual([''])
    expect(logged(ev, 'asr_retry')).toEqual([])
    expect(ev.notice).not.toHaveBeenCalled()
  })
})
