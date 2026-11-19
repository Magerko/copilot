import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AsrConfig } from '../src/main/asr/manager'

// A fake whisper-server: start() resolves when the test says so (or at once with autoStart); every instance is recorded.
const servers: FakeSidecar[] = []
let autoStart = false
class FakeSidecar {
  stopped = false
  started = false
  crashed = false
  private release!: () => void
  readonly ready = new Promise<void>((r) => (this.release = r))
  constructor(readonly opts: { modelPath: string; onExit?: (code: number | null) => void }) {
    servers.push(this)
  }
  get running() {
    return this.started && !this.stopped && !this.crashed
  }
  get recentOutput() {
    return []
  }
  async start() {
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
  async transcribe() {
    if (!this.running) throw new Error('not running')
    return { text: 'привіт', lang: 'uk', ms: 5, noSpeech: 0, avgLogprob: 0 }
  }
}

vi.mock('../src/main/asr/whisper', async (orig) => ({ ...(await orig<object>()), WhisperSidecar: FakeSidecar }))

const { AsrManager } = await import('../src/main/asr/manager')

const CFG: AsrConfig = { backend: 'cpu', model: 'small', language: 'uk', vocabulary: [], threads: 8 }

function setup() {
  servers.length = 0
  const assets = { serverPath: () => '/bin/whisper-server', hasModel: () => true, modelPath: (m: string) => `/models/${m}.bin` }
  const ev = { status: () => {}, segment: vi.fn(), log: vi.fn() }
  const mgr = new AsrManager(assets as never, (() => Promise.reject(new Error('no net'))) as never, CFG, ev)
  return { mgr, ev }
}

afterEach(() => {
  autoStart = false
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

