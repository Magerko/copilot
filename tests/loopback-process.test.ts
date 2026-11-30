import { spawn } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NativeLoopback } from '../src/main/audio/loopback'
import type { SystemAudioMessage } from '../src/shared/types'

vi.mock('node:child_process', () => ({
  spawn: vi.fn(),
  execFile: vi.fn((_file: string, _args: string[], _opts: unknown, cb: (e: null, r: { stdout: string }) => void) => cb(null, { stdout: '' }))
}))

class FakeHelper extends EventEmitter {
  stdin = new PassThrough()
  stdout = new PassThrough()
  stderr = new PassThrough()
  kill = vi.fn(() => {
    setImmediate(() => this.emit('close', null))
    return true
  })
}

describe('helper process', () => {
  let child: FakeHelper
  let audio: NativeLoopback
  let sent: SystemAudioMessage[]
  const start = () => audio.tryStart('token', 'output', (m) => void sent.push(m))
  const spawned = (times = 1) => vi.waitFor(() => expect(spawn).toHaveBeenCalledTimes(times))
  const ready = async () => {
    const started = start()
    await spawned()
    child.stderr.write('READY\r\n')
    await expect(started).resolves.toEqual({ label: 'Headphones' })
  }

  beforeEach(() => {
    vi.mocked(spawn).mockReset()
    child = new FakeHelper()
    vi.mocked(spawn).mockImplementation(() => child as unknown as ReturnType<typeof spawn>)
    sent = []
    audio = new NativeLoopback('loopback.exe', () => {}, 200)
    vi.spyOn(audio, 'devices').mockResolvedValue([{ id: 'output', label: 'Headphones' }])
  })

  afterEach(() => {
    audio.stopAll()
  })

  it.each([
    [1, 'helper_failed'],
    [-532462766, 'helper_failed'], // an unhandled .NET exception
    [3, 'device']
  ])('exit code %s before READY is reported as %s', async (code, failed) => {
    const started = start()
    await spawned()
    child.emit('close', code)
    await expect(started).resolves.toEqual({ failed })
    expect(sent).toEqual([])
  })

  it.each([
    [1, 'helper_failed'],
    [null, 'helper_failed'],
    [0, 'helper_failed'],
    [3, 'device']
  ])('exit code %s mid-session is reported once as %s', async (code, failed) => {
    await ready()
    child.emit('close', code)
    await vi.waitFor(() => expect(sent).toEqual([{ token: 'token', failed }]))
  })

  it('kills a helper that never says READY and calls it unresponsive', async () => {
    await expect(start()).resolves.toEqual({ failed: 'helper_timeout' })
    expect(child.kill).toHaveBeenCalledOnce()
    await new Promise((r) => setTimeout(r, 20))
    expect(sent).toEqual([])
  })

  it('reports a start error by its kind and leaves the token free', async () => {
    const started = start()
    await spawned()
    child.emit('error', Object.assign(new Error('spawn'), { code: 'ENOENT' }))
    child.emit('close', -4058)
    await expect(started).resolves.toEqual({ failed: 'helper_missing' })
    child = new FakeHelper()
    const again = start()
    await spawned(2)
    child.stderr.write('READY\r\n')
    await expect(again).resolves.toEqual({ label: 'Headphones' })
  })

  it('treats a helper stopped while starting as cancelled, not as one to fall back from', async () => {
    const started = start()
    await spawned()
    const stopping = audio.stop('token')
    child.emit('close', 0)
    await stopping
    await expect(started).rejects.toThrow('Capture cancelled')
    expect(sent).toEqual([])
  })

  it('reports nothing when a running helper is stopped', async () => {
    await ready()
    const stopping = audio.stop('token')
    child.emit('close', 0)
    await stopping
    await new Promise((r) => setTimeout(r, 20))
    expect(sent).toEqual([])
  })
})
