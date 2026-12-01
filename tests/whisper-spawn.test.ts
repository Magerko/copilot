import { EventEmitter } from 'node:events'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const fake = vi.hoisted(() => ({ spawn: null as null | ((exe: string, args: readonly string[]) => unknown) }))
vi.mock('node:child_process', async (orig) => {
  const real = await orig<typeof import('node:child_process')>()
  return { ...real, spawn: (...a: Parameters<typeof real.spawn>) => (fake.spawn ? fake.spawn(a[0], a[1] as readonly string[]) : real.spawn(...a)) }
})

import { AsrManager } from '../src/main/asr/manager'
import { WhisperSidecar } from '../src/main/asr/whisper'
import { setLang, UI_LANGS } from '../src/shared/i18n'

const dir = mkdtempSync(join(tmpdir(), 'copilot-spawn-'))
const exe = (name: string, body?: string) => {
  if (body !== undefined) writeFileSync(join(dir, name), body)
  return join(dir, name)
}
const refused = async () => {
  throw new TypeError('fetch failed')
}
const healthy = async () => Response.json({ text: '' })

class Proc extends EventEmitter {
  exitCode: number | null = null
  kill = vi.fn(() => true)
  constructor(readonly pid?: number) {
    super()
  }
}

function manager(serverPath: string, fetch: () => Promise<Response>) {
  const assets = { serverPath: () => serverPath, hasModel: () => true, modelPath: () => 'm.bin' }
  const log = vi.fn()
  const cfg = { backend: 'cpu' as const, model: 'base', language: 'ru' as const, vocabulary: [], threads: 1 }
  const mgr = new AsrManager(assets as never, fetch as never, cfg, { segment: () => {}, status: () => {}, log })
  return { mgr, log }
}

beforeEach(() => setLang('en'))
afterEach(() => void (fake.spawn = null))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

// vitest fails a run with an unhandled 'error' event, which is what these left behind.
describe('an engine that cannot be started', () => {
  it('that is missing is an error the user can read, at once', async () => {
    const { mgr, log } = manager(exe('none.exe'), refused)
    const t0 = Date.now()
    expect(await mgr.ensure()).toBe(false)
    expect(Date.now() - t0).toBeLessThan(5000)
    expect(mgr.status.error).toBe('Could not start whisper-server (ENOENT): the engine file was not found — install speech recognition again')
    expect(mgr.status.running).toBe(false)
    expect(log).toHaveBeenCalledWith('asr_start_fail', expect.objectContaining({ message: mgr.status.error }))
  })

  it.runIf(process.platform === 'win32')('that is not a program is one too', async () => {
    for (const [name, body] of [
      ['text.exe', 'not a program'],
      ['empty.exe', '']
    ]) {
      const { mgr } = manager(exe(name, body), refused)
      expect(await mgr.ensure()).toBe(false)
      expect(mgr.status.error).toMatch(/^Could not start whisper-server \(\w+\): the engine file is damaged or blocked by an antivirus/)
    }
  })

  it('that is blocked says so, in every language', async () => {
    const texts: (string | null)[] = []
    for (const l of UI_LANGS) {
      setLang(l)
      const proc = new Proc()
      fake.spawn = () => (setTimeout(() => proc.emit('error', Object.assign(new Error('spawn EACCES'), { code: 'EACCES' })), 5), proc)
      const { mgr } = manager(exe('x.exe'), refused)
      expect(await mgr.ensure()).toBe(false)
      texts.push(mgr.status.error)
    }
    expect(new Set(texts).size).toBe(4)
    expect(texts).toContain(
      'Не удалось запустить whisper-server (EACCES): запуск заблокирован (антивирус или права доступа) — добавьте папку приложения в исключения'
    )
  })

  it('starts the next time, when it can', async () => {
    let up = false
    const { mgr } = manager(exe('none.exe'), () => (up ? healthy() : refused()))
    expect(await mgr.ensure()).toBe(false)
    expect(await mgr.ensure()).toBe(false)
    fake.spawn = () => new Proc(42)
    up = true
    expect(await mgr.ensure()).toBe(true)
    expect(mgr.status).toMatchObject({ error: null, running: true })
    mgr.stop()
  })

  it('a failed kill of a running one does not count', async () => {
    const proc = new Proc(42)
    fake.spawn = () => proc
    const sc = new WhisperSidecar({ serverPath: exe('x.exe'), modelPath: 'm', threads: 1 }, healthy as never)
    await sc.start()
    proc.emit('error', new Error('kill EPERM'))
    expect(sc.running).toBe(true)
  })
})

// The port is asked for before there is a process to kill.
describe('a server stopped while it looks for a port', () => {
  const procs: Proc[] = []
  beforeEach(() => {
    procs.length = 0
    fake.spawn = () => {
      const proc = new Proc(42)
      procs.push(proc)
      return proc
    }
  })
  const settle = () => new Promise((r) => setTimeout(r, 50))

  it('is not started', async () => {
    const { mgr, log } = manager(exe('x.exe'), healthy)
    const start = mgr.ensure()
    mgr.stop()
    expect(await start).toBe(false)
    await settle()
    expect(procs).toHaveLength(0)
    expect(mgr.status).toMatchObject({ running: false, error: null })
    expect(log).not.toHaveBeenCalled()
  })

  it('is started once when wanted again', async () => {
    const { mgr } = manager(exe('x.exe'), healthy)
    const first = mgr.ensure()
    mgr.stop()
    const second = mgr.ensure()
    expect(await first).toBe(false)
    expect(await second).toBe(true)
    await settle()
    expect(procs).toHaveLength(1)
    expect(mgr.status).toMatchObject({ running: true, error: null })
    mgr.stop()
    expect(procs[0].kill).toHaveBeenCalledTimes(1)
  })

  it('has one process even when one sidecar is stopped and started at once', async () => {
    const exits: (number | null)[] = []
    const sc = new WhisperSidecar({ serverPath: exe('x.exe'), modelPath: 'm', threads: 1, onExit: (c) => exits.push(c) }, healthy as never)
    const first = sc.start().catch(String)
    sc.stop()
    const second = sc.start()
    expect(await first).toContain('stopped')
    await second
    expect(procs).toHaveLength(1)
    // The stopped one exits late, and that is no crash of the next.
    sc.stop()
    await sc.start()
    procs[0].emit('exit', 1)
    expect(sc.running).toBe(true)
    expect(exits).toEqual([])
    procs[1].emit('exit', 2)
    expect(sc.running).toBe(false)
    expect(exits).toEqual([2])
  })

  it('that is already loading is killed and does not come up', async () => {
    const { mgr } = manager(exe('x.exe'), refused)
    const start = mgr.ensure()
    await vi.waitFor(() => expect(procs).toHaveLength(1))
    mgr.stop()
    expect(await start).toBe(false)
    expect(procs[0].kill).toHaveBeenCalledTimes(1)
    expect(procs).toHaveLength(1)
  })
})

describe('the connection to the server', () => {
  // Stands in for whisper-server on the port it was told to take.
  let http: Server
  let connections = 0
  let inferences = 0
  let onInference: (req: IncomingMessage, res: ServerResponse, n: number) => void
  const answer = (res: ServerResponse) => res.setHeader('content-type', 'application/json').end(JSON.stringify({ text: 'привет', segments: [] }))

  beforeEach(() => {
    connections = inferences = 0
    onInference = (_req, res) => answer(res)
    http = createServer((req, res) => {
      req.resume().on('end', () => {
        if (req.url!.endsWith('/health')) return void res.end('{}')
        onInference(req, res, ++inferences)
      })
    }).on('connection', () => connections++)
    fake.spawn = (_exe, args) => {
      http.listen(Number(args[args.indexOf('--port') + 1]), '127.0.0.1')
      return new Proc(42)
    }
  })
  afterEach(() => new Promise<void>((r) => (http.closeAllConnections(), http.close(() => r()))))

  function live() {
    const assets = { serverPath: () => exe('x.exe'), hasModel: () => true, modelPath: () => 'm.bin' }
    const ev = { segment: vi.fn(), status: () => {}, log: vi.fn(), notice: vi.fn() }
    const cfg = { backend: 'cpu' as const, model: 'base', language: 'ru' as const, vocabulary: [], threads: 1 }
    const mgr = new AsrManager(assets as never, fetch, cfg, ev)
    const job = { sessionId: 's', utteranceId: 'u', source: 'remote' as const, pcm: new Int16Array(1600), startMs: 0, endMs: 100, final: true }
    return { mgr, ev, job }
  }

  it('is a new one for every request, so none is sent into one the server has dropped', async () => {
    const sc = new WhisperSidecar({ serverPath: exe('x.exe'), modelPath: 'm', threads: 1 }, fetch)
    await sc.start()
    const before = connections
    for (let i = 0; i < 3; i++) expect((await sc.transcribe(new Int16Array(1600), 'ru', '')).text).toBe('привет')
    expect(connections - before).toBe(3)
    sc.stop()
  })

  it('that breaks off is made again, and the phrase is shown once', async () => {
    // The first one is the warm-up.
    onInference = (req, res, n) => void (n === 2 ? req.socket.destroy() : answer(res))
    const { mgr, ev, job } = live()
    mgr.push(job)
    await mgr.settled(['remote'])
    expect(ev.segment.mock.calls.map(([s]) => s.text)).toEqual(['привет'])
    expect(inferences).toBe(3)
    expect(ev.log).toHaveBeenCalledWith('asr_retry', expect.objectContaining({ code: expect.stringMatching(/^(ECONNRESET|UND_ERR_SOCKET)$/) }))
    expect(ev.notice).not.toHaveBeenCalled()
    mgr.stop()
  })

  it('that is refused every time is reported', async () => {
    const { mgr, ev, job } = live()
    await mgr.ensure()
    await vi.waitFor(() => expect(inferences).toBe(1))
    http.closeAllConnections()
    await new Promise((r) => http.close(r))
    mgr.push(job)
    await mgr.settled(['remote'])
    await new Promise((r) => setTimeout(r, 20))
    expect(ev.segment.mock.calls.map(([s]) => s.text)).toEqual([''])
    expect(ev.log).toHaveBeenCalledWith('asr_error', { message: 'fetch failed', code: 'ECONNREFUSED' })
    expect(ev.notice).toHaveBeenCalledTimes(1)
    mgr.stop()
  })
})
