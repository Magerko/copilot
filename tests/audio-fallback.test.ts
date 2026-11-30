import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CaptureController, probeLevel, type CaptureOptions } from '../src/renderer/lib/audio'
import { api, km } from '../src/renderer/lib/api'
import { EARLY_ENDS, HELPER_RESTARTS, RemotePolicy, STABLE_MS } from '../src/renderer/lib/remotePolicy'
import { LOOPBACK_REASON, SYSTEM_FALLBACK } from '../src/shared/loopback'
import type { HelperFailure, LoopbackFailure, SystemAudioMessage, SystemAudioStart } from '../src/shared/types'

vi.mock('../src/renderer/lib/api', () => ({
  km: { sendAudio: vi.fn(), sendAudioStatus: vi.fn(), sendLevel: vi.fn(), onSystemAudio: vi.fn() },
  api: { systemAudio: { devices: vi.fn(), start: vi.fn(), stop: vi.fn() } }
}))

const HELPER_FAILURES: HelperFailure[] = ['helper_missing', 'helper_failed', 'helper_timeout']
const opts: CaptureOptions = { sessionId: 'session', micDeviceId: null, systemDeviceId: 'sonar-chat', captureMic: false, captureSystem: true }
const DEVICES = [{ id: 'sonar-chat', label: 'Sonar Chat' }]

// What the system would really hold open: helper processes by token, and getDisplayMedia streams.
let helpers: Set<string>
let systemStreams: Set<object>
let listeners: Set<(m: SystemAudioMessage) => void>
let outputs: string[]
let devicechange: (() => void) | null
let overlapped: boolean
let endSystemStream: () => void
let capture: CaptureController

const getDisplayMedia = vi.fn()
const helperStart = vi.mocked(api.systemAudio.start)
const helperStop = vi.mocked(api.systemAudio.stop)
const listDevices = vi.mocked(api.systemAudio.devices)

function note(): void {
  if (helpers.size + systemStreams.size > 1) overlapped = true
}

const helperWorks = async (token: string): Promise<SystemAudioStart> => {
  helpers.add(token)
  note()
  return { label: 'Sonar Chat' }
}
const helperFails = (failed: LoopbackFailure) => async (): Promise<SystemAudioStart> => ({ failed })

/** The running helper process dies. */
function helperDies(failed: LoopbackFailure): void {
  const [token] = helpers
  helpers.delete(token)
  for (const cb of [...listeners]) cb({ token, failed })
}

function systemStream() {
  let onEnded = () => {}
  const stream = {
    getAudioTracks: () => [track],
    getVideoTracks: () => [],
    getTracks: () => [track],
    removeTrack: () => {}
  }
  const track = {
    label: 'System audio',
    getSettings: () => ({ deviceId: 'system' }),
    addEventListener: (_e: string, cb: () => void) => {
      onEnded = cb
    },
    stop: () => systemStreams.delete(stream)
  }
  endSystemStream = () => {
    systemStreams.delete(stream)
    onEnded()
  }
  systemStreams.add(stream)
  note()
  return stream
}

const statuses = () =>
  vi
    .mocked(km.sendAudioStatus)
    .mock.calls.map(([m]) => m as { source: string; state: string; k: string; v?: Record<string, string> })
    .filter((m) => m.source === 'remote')
const last = () => statuses().at(-1)!
const states = () => statuses().map((s) => s.state)
const fallbackStatus = (why: HelperFailure) => ({ source: 'remote', state: 'warn', k: SYSTEM_FALLBACK, v: { why: LOOPBACK_REASON[why] } })
const settle = (ms = 0) => vi.advanceTimersByTimeAsync(ms)

/** Nothing left running and nothing scheduled. */
function expectIdle(): void {
  expect(helpers.size).toBe(0)
  expect(systemStreams.size).toBe(0)
  expect(listeners.size).toBe(0)
  expect(vi.getTimerCount()).toBe(0)
  expect(devicechange).toBeNull()
}

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers()
  helpers = new Set()
  systemStreams = new Set()
  listeners = new Set()
  outputs = ['headset']
  devicechange = null
  overlapped = false
  capture = new CaptureController()
  listDevices.mockReset().mockResolvedValue(DEVICES)
  helperStart.mockReset().mockImplementation(helperWorks)
  helperStop.mockReset().mockImplementation(async (token) => void helpers.delete(token))
  getDisplayMedia.mockReset().mockImplementation(async () => systemStream())
  vi.mocked(km.onSystemAudio).mockImplementation((cb) => {
    listeners.add(cb)
    return () => void listeners.delete(cb)
  })
  vi.stubGlobal('navigator', {
    mediaDevices: {
      getUserMedia: vi.fn(),
      getDisplayMedia,
      enumerateDevices: vi.fn(async () => outputs.map((deviceId) => ({ kind: 'audiooutput', deviceId, groupId: deviceId }))),
      addEventListener: (_e: string, cb: () => void) => {
        devicechange = cb
      },
      removeEventListener: () => {
        devicechange = null
      }
    }
  })
  vi.stubGlobal('window', { setInterval: (fn: () => void, ms: number) => setInterval(fn, ms) })
  vi.stubGlobal(
    'AudioContext',
    class {
      audioWorklet = { addModule: async () => {} }
      close = async () => {}
      createMediaStreamSource() {
        return { connect: () => {} }
      }
    }
  )
  vi.stubGlobal(
    'AudioWorkletNode',
    class {
      port = { onmessage: null }
    }
  )
})

afterEach(async () => {
  const stopping = capture.stop()
  await settle(60_000)
  await stopping
  expectIdle()
  expect(overlapped).toBe(false)
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('a helper that does not start', () => {
  it.each(HELPER_FAILURES)('%s: captures all Windows audio and says why', async (failed) => {
    helperStart.mockImplementation(helperFails(failed))
    await capture.start(opts)
    expect(getDisplayMedia).toHaveBeenCalledOnce()
    expect(systemStreams.size).toBe(1)
    expect(statuses()).toEqual([fallbackStatus(failed)])
    await settle(60_000)
    expect(helperStart).toHaveBeenCalledOnce()
    expect(statuses()).toHaveLength(1)
  })

  it('is tried again in the next session and after a pause: the choice itself is not changed', async () => {
    helperStart.mockImplementationOnce(helperFails('helper_failed')).mockImplementationOnce(helperFails('helper_failed'))
    await capture.start(opts)
    await capture.pause()
    expect(last().state).toBe('off')
    expect(systemStreams.size).toBe(0)
    await capture.resume()
    expect(helperStart).toHaveBeenCalledTimes(2)
    expect(last()).toEqual(fallbackStatus('helper_failed'))
    await capture.stop()
    await capture.start(opts)
    expect(helperStart).toHaveBeenLastCalledWith(expect.any(String), 'sonar-chat')
    expect(last()).toEqual({ source: 'remote', state: 'ok', k: 'Sonar Chat' })
    expect(systemStreams.size).toBe(0)
  })

  it('reports both reasons when all Windows audio cannot be captured either', async () => {
    helperStart.mockImplementation(helperFails('helper_missing'))
    getDisplayMedia.mockRejectedValue(new Error('NotReadableError'))
    await capture.start(opts)
    expect(last()).toEqual({
      source: 'remote',
      state: 'error',
      k: 'звук собеседника недоступен: {why}, а весь звук Windows захватить не удалось: {msg}',
      v: { why: LOOPBACK_REASON.helper_missing, msg: 'NotReadableError' }
    })
    for (let i = 0; i < 10; i++) devicechange!()
    await settle(60_000)
    expect(statuses()).toHaveLength(1)
    expect(helperStart).toHaveBeenCalledOnce()
    expect(getDisplayMedia).toHaveBeenCalledOnce()
  })

  it.each([
    ['the device is unavailable', helperFails('device'), LOOPBACK_REASON.device],
    ['the request is rejected', () => Promise.reject(new Error('Capture cancelled')), 'Capture cancelled']
  ])('is not the case when %s: no silent switch to everything', async (_name, start, msg) => {
    helperStart.mockImplementation(start)
    await capture.start(opts)
    await settle(60_000)
    expect(getDisplayMedia).not.toHaveBeenCalled()
    expect(statuses()).toEqual([{ source: 'remote', state: 'error', k: 'звук собеседника недоступен: {msg}', v: { msg } }])
  })
})

describe('device changes', () => {
  it('during the fallback neither ask the helper nor reconnect while the outputs are the same', async () => {
    helperStart.mockImplementation(helperFails('helper_failed'))
    listDevices.mockRejectedValue(new Error('helper'))
    await capture.start(opts)
    for (let i = 0; i < 20; i++) {
      devicechange!()
      await settle(300)
    }
    expect(listDevices).not.toHaveBeenCalled()
    expect(helperStart).toHaveBeenCalledOnce()
    expect(getDisplayMedia).toHaveBeenCalledOnce()
    expect(statuses()).toHaveLength(1)
  })

  it('during the fallback follow a new output device once, still with all Windows audio', async () => {
    helperStart.mockImplementation(helperFails('helper_failed'))
    await capture.start(opts)
    outputs = ['speakers']
    devicechange!()
    devicechange!()
    await settle(2000)
    devicechange!()
    await settle(2000)
    expect(getDisplayMedia).toHaveBeenCalledTimes(2)
    expect(helperStart).toHaveBeenCalledOnce()
    expect(states()).toEqual(['warn', 'warn', 'warn'])
    expect(last()).toEqual(fallbackStatus('helper_failed'))
  })

  it('do not disturb a running capture when the device list fails', async () => {
    await capture.start(opts)
    listDevices.mockRejectedValue(new Error('helper'))
    for (let i = 0; i < 5; i++) devicechange!()
    await settle(5000)
    expect(helpers.size).toBe(1)
    expect(states()).toEqual(['ok'])
  })

  it('that the list answers only after the fallback are ignored', async () => {
    await capture.start(opts)
    let answer!: (d: typeof DEVICES) => void
    listDevices.mockReturnValueOnce(new Promise((r) => (answer = r)))
    devicechange!()
    await settle()
    helperStart.mockImplementation(helperFails('helper_failed'))
    helperDies('helper_failed')
    await settle(1000)
    expect(last()).toEqual(fallbackStatus('helper_failed'))
    answer([])
    await settle(5000)
    expect(getDisplayMedia).toHaveBeenCalledOnce()
    expect(systemStreams.size).toBe(1)
    expect(last()).toEqual(fallbackStatus('helper_failed'))
  })
})

describe('a helper that dies mid-session', () => {
  it('is restarted a fixed number of times, then all Windows audio takes over for good', async () => {
    await capture.start(opts)
    for (let i = 0; i < HELPER_RESTARTS; i++) {
      helperDies('helper_failed')
      await settle(1000)
      expect(helpers.size).toBe(1)
      expect(getDisplayMedia).not.toHaveBeenCalled()
    }
    helperDies('helper_failed')
    await settle(1000)
    expect(helperStart).toHaveBeenCalledTimes(1 + HELPER_RESTARTS)
    expect(states()).toEqual(['ok', 'warn', 'ok', 'warn', 'ok', 'warn'])
    expect(last()).toEqual(fallbackStatus('helper_failed'))
    await settle(10 * 60_000)
    expect(helperStart).toHaveBeenCalledTimes(1 + HELPER_RESTARTS)
    expect(getDisplayMedia).toHaveBeenCalledOnce()
    expect(statuses()).toHaveLength(6)
  })

  it('counts crashes over the whole session, however far apart they are', async () => {
    await capture.start(opts)
    for (let i = 0; i <= HELPER_RESTARTS; i++) {
      await settle(5 * 60_000)
      helperDies('helper_failed')
      await settle(1000)
    }
    expect(last()).toEqual(fallbackStatus('helper_failed'))
  })

  it('falls back at once when it cannot be started again', async () => {
    await capture.start(opts)
    helperStart.mockImplementation(helperFails('helper_missing'))
    helperDies('helper_failed')
    await settle(1000)
    expect(helperStart).toHaveBeenCalledTimes(2)
    expect(last()).toEqual(fallbackStatus('helper_missing'))
  })

  it('and whose death arrives before its start has been handled does not leave a dead channel behind', async () => {
    helperStart.mockImplementationOnce(async (token) => {
      for (const cb of [...listeners]) cb({ token, failed: 'helper_failed' })
      return { label: 'Sonar Chat' }
    })
    await capture.start(opts)
    await settle(1000)
    expect(helpers.size).toBe(1)
    expect(listeners.size).toBe(1)
    expect(vi.getTimerCount()).toBe(1)
    expect(states()).toEqual(['warn', 'ok'])
  })

  it('in the same way on every start still ends in the fallback', async () => {
    helperStart.mockImplementation(async (token) => {
      for (const cb of [...listeners]) cb({ token, failed: 'helper_failed' })
      return { label: 'Sonar Chat' }
    })
    await capture.start(opts)
    await settle(60_000)
    expect(helperStart).toHaveBeenCalledTimes(1 + HELPER_RESTARTS)
    expect(last()).toEqual(fallbackStatus('helper_failed'))
  })
})

describe('a selected device that goes away', () => {
  it('is waited for without capturing everything, even if the helper breaks meanwhile', async () => {
    await capture.start(opts)
    listDevices.mockResolvedValue([])
    helperStart.mockImplementation(helperFails('device'))
    helperDies('device')
    devicechange!()
    await settle(1000)
    expect(last()).toMatchObject({ state: 'error', v: { msg: LOOPBACK_REASON.device } })
    listDevices.mockRejectedValue(new Error('helper'))
    for (let i = 0; i < 10; i++) devicechange!()
    await settle(60_000)
    expect(getDisplayMedia).not.toHaveBeenCalled()
    expect(helperStart).toHaveBeenCalledTimes(2)
    listDevices.mockResolvedValue(DEVICES)
    helperStart.mockImplementation(helperWorks)
    devicechange!()
    await settle(1000)
    expect(last()).toEqual({ source: 'remote', state: 'ok', k: 'Sonar Chat' })
    expect(getDisplayMedia).not.toHaveBeenCalled()
  })

  it('together with the helper is not replaced by everything', async () => {
    await capture.start(opts)
    helperStart.mockImplementation(helperFails('helper_missing'))
    helperDies('device')
    await settle(60_000)
    expect(getDisplayMedia).not.toHaveBeenCalled()
    expect(last()).toMatchObject({ state: 'error', v: { msg: LOOPBACK_REASON.helper_missing } })
  })

  it('falls back when it is back but the helper no longer starts', async () => {
    helperStart.mockImplementationOnce(helperFails('device')).mockImplementation(helperFails('helper_failed'))
    await capture.start(opts)
    devicechange!()
    await settle(1000)
    expect(last()).toEqual(fallbackStatus('helper_failed'))
  })

  it.each(['device', 'system'])('over and over (%s) is given up instead of reconnecting forever', async (kind) => {
    if (kind === 'system') helperStart.mockImplementation(helperFails('helper_failed'))
    await capture.start(opts)
    for (let i = 0; i < 30; i++) {
      if (kind === 'system') endSystemStream()
      else if (helpers.size) helperDies('device')
      await settle(1000)
    }
    expect(kind === 'system' ? getDisplayMedia : helperStart).toHaveBeenCalledTimes(1 + EARLY_ENDS)
    expect(last().state).toBe('error')
    expect(helpers.size + systemStreams.size).toBe(0)
  })
})

describe('stopping while the source is being switched', () => {
  it('before the helper has failed: nothing is opened and no status follows', async () => {
    let fail!: (r: SystemAudioStart) => void
    helperStart.mockReturnValueOnce(new Promise((r) => (fail = r)))
    const starting = capture.start(opts)
    await settle()
    await capture.stop()
    fail({ failed: 'helper_timeout' })
    await starting
    expect(getDisplayMedia).not.toHaveBeenCalled()
    expect(statuses()).toEqual([])
    expectIdle()
  })

  it('while all Windows audio is being opened: the stream is released', async () => {
    helperStart.mockImplementation(helperFails('helper_failed'))
    let open!: () => void
    getDisplayMedia.mockImplementationOnce(() => new Promise((r) => (open = () => r(systemStream()))))
    const starting = capture.start(opts)
    await settle()
    await capture.stop()
    open()
    await starting
    expect(statuses()).toEqual([])
    expectIdle()
  })

  it('while waiting to restart a crashed helper: the restart is dropped', async () => {
    await capture.start(opts)
    helperDies('helper_failed')
    await settle(100)
    await capture.stop()
    await settle(60_000)
    expect(helperStart).toHaveBeenCalledOnce()
    expectIdle()
  })

  it('while a crashed helper is being closed: no status after the stop', async () => {
    await capture.start(opts)
    let closed!: () => void
    helperStop.mockReturnValueOnce(new Promise((r) => (closed = () => r(undefined))))
    helperDies('helper_failed')
    await capture.stop()
    const before = statuses().length
    closed()
    await settle(60_000)
    expect(statuses()).toHaveLength(before)
    expectIdle()
  })

  it('and starting a new session at once leaves exactly one source, the new one', async () => {
    let fail!: (r: SystemAudioStart) => void
    helperStart.mockReturnValueOnce(new Promise((r) => (fail = r)))
    const first = capture.start(opts)
    await settle()
    const second = capture.start({ ...opts, sessionId: 'second' })
    await settle()
    fail({ failed: 'helper_failed' })
    await Promise.all([first, second])
    await settle(1000)
    expect(helpers.size).toBe(1)
    expect(getDisplayMedia).not.toHaveBeenCalled()
    expect(states()).toEqual(['ok'])
  })

  it('and starting a new session while the old one still waits for the microphone opens one source', async () => {
    const mic = (): unknown => {
      const track = { label: 'mic', getSettings: () => ({}), addEventListener: () => {}, stop: () => {} }
      return { getAudioTracks: () => [track], getVideoTracks: () => [], getTracks: () => [track], removeTrack: () => {} }
    }
    let grant!: () => void
    const getUserMedia = vi.mocked(navigator.mediaDevices.getUserMedia) as unknown as ReturnType<typeof vi.fn>
    getUserMedia.mockReturnValueOnce(new Promise((r) => (grant = () => r(mic()))))
    const first = capture.start({ ...opts, captureMic: true })
    await settle()
    const second = capture.start(opts)
    await settle()
    grant()
    await Promise.all([first, second])
    expect(helperStart).toHaveBeenCalledOnce()
    expect(listeners.size).toBe(1)
  })

  it('two starts in a row while the old helper closes slowly open one source, the last one', async () => {
    await capture.start(opts)
    helperStop.mockImplementationOnce(async (token) => {
      helpers.delete(token)
      await new Promise((r) => setTimeout(r, 1000))
    })
    const getUserMedia = vi.mocked(navigator.mediaDevices.getUserMedia).mockRejectedValue(new Error('no microphone'))
    const next = { ...opts, captureMic: true }
    const all = [capture.start({ ...next, systemDeviceId: 'first' }), capture.start({ ...next, systemDeviceId: 'second' })]
    await settle(5000)
    await Promise.all(all)
    expect(getUserMedia).toHaveBeenCalledOnce()
    expect(helperStart.mock.calls.map(([, id]) => id)).toEqual(['sonar-chat', 'second'])
    expect(listeners.size).toBe(1)
  })

  it('a reconnect of the old session does not block one in the new session', async () => {
    await capture.start(opts)
    helperDies('helper_failed')
    await settle(100)
    const again = capture.start(opts)
    await settle(100)
    await again
    helperDies('helper_failed')
    await settle(2000)
    expect(helpers.size).toBe(1)
    expect(last().state).toBe('ok')
  })

  it('pause, resume and stop in a row while the helper closes slowly end stopped', async () => {
    helperStop.mockImplementation(async (token) => {
      await new Promise((r) => setTimeout(r, 1000))
      helpers.delete(token)
    })
    await capture.start(opts)
    const all = [capture.pause(), capture.resume(), capture.stop()]
    await settle(5000)
    await Promise.all(all)
    expect(helperStart).toHaveBeenCalledOnce()
    expectIdle()
  })

  it('a pause that comes while a start still waits for the old helper can be resumed', async () => {
    await capture.start(opts)
    helperStop.mockImplementationOnce(async (token) => {
      helpers.delete(token)
      await new Promise((r) => setTimeout(r, 1000))
    })
    const all = [capture.start({ ...opts, sessionId: 'second' }), capture.pause()]
    await settle(5000)
    await Promise.all(all)
    expect(helperStart).toHaveBeenCalledOnce()
    expect(last()).toMatchObject({ state: 'off', k: 'пауза' })
    await capture.resume()
    expect(helpers.size).toBe(1)
  })

  it('pause and resume in a row while the helper closes slowly end capturing, and the status says so', async () => {
    helperStart.mockImplementation(async (token) => {
      helpers.add(token) // The old process may still be closing here, but nobody listens to it any more.
      return { label: 'Sonar Chat' }
    })
    helperStop.mockImplementation(async (token) => {
      await new Promise((r) => setTimeout(r, 1000))
      helpers.delete(token)
    })
    await capture.start(opts)
    const all = [capture.pause(), capture.resume()]
    await settle(5000)
    await Promise.all(all)
    expect(helpers.size).toBe(1)
    expect(listeners.size).toBe(1)
    expect(last().state).toBe('ok')
  })
})

describe('the settings probe', () => {
  it('says that all Windows audio was checked instead of the device', async () => {
    helperStart.mockImplementation(helperFails('helper_missing'))
    const probing = probeLevel('remote', 'sonar-chat', 100)
    await settle(100)
    await expect(probing).resolves.toEqual({ max: 0, fallback: 'helper_missing' })
    expect(systemStreams.size).toBe(0)
  })

  it('does not name a fallback when the device itself was checked', async () => {
    const probing = probeLevel('remote', 'sonar-chat', 100)
    await settle(100)
    await expect(probing).resolves.toEqual({ max: 0, fallback: null })
  })

  it('fails with both reasons when neither works', async () => {
    helperStart.mockImplementation(helperFails('helper_missing'))
    getDisplayMedia.mockRejectedValue(new Error('NotReadableError'))
    await expect(probeLevel('remote', 'sonar-chat', 0)).rejects.toThrow(
      'the helper loopback.exe was not found, and all Windows audio could not be captured: NotReadableError'
    )
  })
})

describe('RemotePolicy', () => {
  it('never uses the helper or a fallback for «automatic»', () => {
    const p = new RemotePolicy(null)
    expect(p.viaHelper).toBe(false)
    expect(p.startFailed(null)).toBe('error')
    expect(p.fallback).toBeNull()
  })

  it('forgives early ends after a stable run', () => {
    const p = new RemotePolicy('d')
    for (let i = 0; i < EARLY_ENDS; i++) expect(p.ended('device', 100)).toBe('reopen')
    expect(p.ended('device', STABLE_MS)).toBe('reopen')
    for (let i = 0; i < EARLY_ENDS; i++) expect(p.ended('device', 100)).toBe('reopen')
    expect(p.ended('device', 100)).toBe('error')
    expect(p.fallback).toBeNull()
  })

  it('waits for a device that is gone instead of falling back when the helper breaks', () => {
    const p = new RemotePolicy('d')
    p.devicePresent(false)
    for (let i = 0; i < HELPER_RESTARTS + 1; i++) expect(p.ended('helper_failed', 100)).toBe('reopen')
    expect(p.fallback).toBeNull()
    expect(p.viaHelper).toBe(true)
  })

  it('still gives up on a missing device that keeps ending at once', () => {
    const p = new RemotePolicy('d')
    p.devicePresent(false)
    for (let i = 0; i < EARLY_ENDS; i++) expect(p.ended('helper_failed', 100)).toBe('reopen')
    expect(p.ended('helper_failed', 100)).toBe('error')
    expect(p.fallback).toBeNull()
  })

  it('falls back after a broken helper once the device is known to be present', () => {
    const p = new RemotePolicy('d')
    p.devicePresent(false)
    p.devicePresent(true)
    for (let i = 0; i < HELPER_RESTARTS; i++) expect(p.ended('helper_failed', 100)).toBe('reopen')
    expect(p.ended('helper_failed', 100)).toBe('fallback')
    expect(p.fallback).toBe('helper_failed')
  })
})
