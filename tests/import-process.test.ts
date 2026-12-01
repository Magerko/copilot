import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { EventEmitter } from 'node:events'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import viteConfig from '../electron.vite.config'
import type { ExtractJob } from '../src/main/context/extract'
import { extractInProcess } from '../src/main/context/import-host'
import { extractIsolated, stopImports, type IsolateOptions } from '../src/main/context/isolate'

const electron = vi.hoisted(() => ({ utilityProcess: { fork: vi.fn() }, app: { getAppMetrics: vi.fn() } }))
vi.mock('electron', () => electron)

class Child extends EventEmitter {
  pid: number | undefined
  sent: unknown[] = []
  kills = 0
  /** Whether kill() works; a process stuck in a loop may ignore it. */
  obeys = true
  postMessage(m: unknown) {
    this.sent.push(m)
  }
  spawned(pid = 41) {
    this.pid = pid
    this.emit('spawn')
  }
  exited(code = 1) {
    this.pid = undefined
    this.emit('exit', code)
  }
  kill() {
    this.kills++
    if (this.obeys) queueMicrotask(() => this.exited(15))
    return true
  }
}

const job: ExtractJob = { kind: 'pdf', data: new Uint8Array([1]), maxChars: 10 }
let child: Child
let memory: number | null
let forced: number[]

const run = (over: Partial<IsolateOptions> = {}, task = job) =>
  extractIsolated(task, {
    start: () => child as never,
    memoryMb: () => memory,
    timeoutMs: 60_000,
    limitMb: 1024,
    pollMs: 200,
    graceMs: 2000,
    forceKill: (pid) => forced.push(pid),
    ...over
  })

beforeEach(() => {
  vi.useFakeTimers()
  child = new Child()
  memory = 100
  forced = []
})
afterEach(() => {
  expect(vi.getTimerCount(), 'no timer outlives an import').toBe(0)
  vi.useRealTimers()
})

const settle = async (ms = 5000) => vi.advanceTimersByTimeAsync(ms)

describe('the import process', () => {
  it('gets the job once it has started, answers and is gone', async () => {
    const p = run()
    expect(child.sent).toEqual([])
    child.spawned()
    expect(child.sent).toEqual([job])
    child.emit('message', { ok: true, pages: ['text'] })
    expect(await p).toEqual({ ok: true, pages: ['text'] })
    expect(child.kills).toBe(1)
    await settle()
    expect(forced).toEqual([])
  })

  it('is killed when it takes too long', async () => {
    const p = run()
    child.spawned()
    await settle(59_999)
    expect(child.kills).toBe(0)
    await settle(1)
    expect(await p).toEqual({ ok: false, reason: 'timeout' })
    expect(child.kills).toBe(1)
    await settle()
  })

  it('is killed when it starts only after the time is up', async () => {
    child.obeys = false
    const p = run()
    await settle(60_000)
    expect(await p).toEqual({ ok: false, reason: 'timeout' })
    await settle()
    expect(forced).toEqual([])
    child.obeys = true
    child.kills = 0
    child.spawned()
    expect(child.sent).toEqual([])
    expect(child.kills).toBe(1)
    await settle()
  })

  it('is killed when it takes too much memory', async () => {
    const p = run()
    child.spawned()
    memory = 1024
    await settle(1000)
    expect(child.kills).toBe(0)
    memory = 1025
    await settle(200)
    expect(await p).toEqual({ ok: false, reason: 'tooBig' })
    expect(child.kills).toBe(1)
    await settle()
  })

  it('goes on when its memory is not known', async () => {
    memory = null
    const p = run()
    child.spawned()
    await settle(1000)
    expect(child.kills).toBe(0)
    child.emit('message', { ok: true, pages: [] })
    expect(await p).toEqual({ ok: true, pages: [] })
    await settle()
  })

  it('reports a crash instead of waiting', async () => {
    const p = run()
    child.spawned()
    child.exited()
    expect(await p).toEqual({ ok: false, reason: 'crashed' })
    expect(child.kills).toBe(0)
  })

  it('reports a V8 failure and takes the process down', async () => {
    const p = run()
    child.spawned()
    child.emit('error', 'FatalError')
    expect(await p).toEqual({ ok: false, reason: 'crashed' })
    await settle()
    expect(child.kills).toBe(1)
  })

  it('reports a process that cannot be started', async () => {
    const start = () => {
      throw new Error('no such file')
    }
    expect(await run({ start })).toEqual({ ok: false, reason: 'crashed' })
  })

  it('is not believed when it answers what the job could not give', async () => {
    const holes: string[] = ['a']
    holes[2] = 'b'
    const forged: [unknown, ExtractJob?][] = [
      [undefined],
      [null],
      ['text'],
      [[]],
      [{}],
      [{ ok: 1, pages: [] }],
      [{ ok: 'true', pages: [] }],
      [{ pages: ['text'] }],
      [{ ok: true }],
      [{ ok: true, pages: 'text' }],
      [{ ok: true, pages: { length: 0 } }],
      [{ ok: true, pages: ['a', 1] }],
      [{ ok: true, pages: [['a']] }],
      [{ ok: true, pages: [null] }],
      [{ ok: true, pages: holes }],
      [{ ok: true, pages: ['12345', '678901'] }],
      [{ ok: true, pages: Array(11).fill('') }],
      [{ ok: true, pages: [] }, { ...job, kind: 'docx' }],
      [{ ok: true, pages: ['a', 'b'] }, { ...job, kind: 'docx' }],
      [{ ok: false }],
      [{ ok: false, reason: 'ok' }],
      [{ ok: false, reason: 'toString' }],
      [{ ok: false, reason: ['password'] }]
    ]
    for (const [answer, task] of forged) {
      child = new Child()
      const p = run({}, task)
      child.spawned()
      child.emit('message', answer)
      expect(await p, JSON.stringify(answer)).toEqual({ ok: false, reason: 'crashed' })
      expect(child.kills).toBe(1)
    }
    await settle()
  })

  it('is believed when it answers what the job could give', async () => {
    const answers: [unknown, ExtractJob?][] = [
      [{ ok: true, pages: ['12345', '', '67890'] }],
      [{ ok: true, pages: ['1234567890'] }, { ...job, kind: 'docx' }],
      ...['password', 'damaged', 'oldDoc', 'tooLong', 'tooBig', 'timeout', 'crashed'].map((reason): [unknown] => [{ ok: false, reason }])
    ]
    for (const [answer, task] of answers) {
      child = new Child()
      const p = run({}, task)
      child.spawned()
      child.emit('message', { ...(answer as object), extra: 1 })
      expect(await p).toEqual(answer)
    }
    await settle()
  })

  it('is killed the hard way when it ignores the first kill', async () => {
    child.obeys = false
    const p = run()
    child.spawned(77)
    child.emit('message', { ok: true, pages: ['x'] })
    expect(await p).toEqual({ ok: true, pages: ['x'] })
    await settle(1999)
    expect(forced).toEqual([])
    await settle(1)
    expect(forced).toEqual([77])
    child.exited()
  })

  it('does not outlive the app', async () => {
    const p = run()
    child.spawned()
    stopImports()
    expect(await p).toEqual({ ok: false, reason: 'crashed' })
    expect(child.kills).toBe(1)
    stopImports()
    expect(child.kills).toBe(1)
  })
})

describe('the memory the app allows an import', () => {
  it('is looked at every 50 ms', async () => {
    electron.utilityProcess.fork.mockReturnValue(child)
    electron.app.getAppMetrics.mockImplementation(() => [{ pid: 41, memory: { workingSetSize: 100, privateBytes: (memory ?? 0) * 1024 } }])
    const p = extractInProcess(job)
    child.spawned()
    await settle(1000)
    expect(child.kills).toBe(0)
    memory = 1025
    await settle(50)
    expect(child.kills).toBe(1)
    expect(await p).toEqual({ ok: false, reason: 'tooBig' })
    await settle()
  })
})

describe('the packaged import process', () => {
  const ROOT = join(__dirname, '..')

  it('is built next to main under the name the app starts', () => {
    const { main } = (viteConfig as unknown as (env: { mode: string }) => { main: { build: { rollupOptions: { input: Record<string, string> } } } })({
      mode: 'production'
    })
    const { input } = main.build.rollupOptions
    expect(Object.keys(input).sort()).toEqual(['import-process', 'index'])
    expect(readFileSync(input['import-process'], 'utf8')).toContain('process.parentPort')
    expect(readFileSync(join(ROOT, 'src/main/context/import-host.ts'), 'utf8')).toContain("join(__dirname, 'import-process.js')")
  })

  it('is the only place that loads the parsers', () => {
    for (const f of ['index.ts', 'context/importers.ts', 'context/isolate.ts', 'context/import-host.ts']) {
      const code = readFileSync(join(ROOT, 'src/main', f), 'utf8')
      expect(code, f).not.toMatch(/pdfjs-dist|mammoth/)
      expect(code, f).not.toMatch(/import \{ (?!type)[^}]*\} from '[^']*\/extract'/)
    }
    expect(readFileSync(join(ROOT, 'src/main/context/import-host.ts'), 'utf8')).toMatch(/import type \{[^}]*\} from '.\/extract'/)
  })
})
