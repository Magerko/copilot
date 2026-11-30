import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLang } from '../src/shared/i18n'
import { MAC_AUDIO_HINT, MAC_MIC_HINT, MAC_SCREEN_HINT } from '../src/shared/media'

const electron = vi.hoisted(() => ({
  desktopCapturer: { getSources: vi.fn() },
  shell: { openExternal: vi.fn(async () => {}) },
  systemPreferences: { getMediaAccessStatus: vi.fn(), askForMediaAccess: vi.fn() }
}))
vi.mock('electron', () => electron)
vi.mock('../src/renderer/lib/api', () => ({
  km: { platform: 'win32', sendAudio: vi.fn(), sendAudioStatus: vi.fn(), sendLevel: vi.fn(), onSystemAudio: vi.fn(() => () => {}) },
  api: { systemAudio: { devices: vi.fn(), start: vi.fn(), stop: vi.fn() }, media: { access: vi.fn() } }
}))

import { ensureMicrophone, mediaAccess, openPrivacyPane, screenSources } from '../src/main/media/permissions'
import { api, km } from '../src/renderer/lib/api'
import { CaptureController, probeLevel, type CaptureOptions } from '../src/renderer/lib/audio'
import { EARLY_ENDS } from '../src/renderer/lib/remotePolicy'

setLang('ru')

const platform = (p: NodeJS.Platform) => {
  vi.stubGlobal('process', Object.create(process, { platform: { value: p } }))
  ;(km as { platform: string }).platform = p
}
const { getSources } = electron.desktopCapturer
const status = electron.systemPreferences.getMediaAccessStatus
const ask = electron.systemPreferences.askForMediaAccess
const never = () => new Promise<never>(() => {})
const screens = [{ id: 'screen:1:0', name: 'Screen' }]

beforeEach(() => {
  vi.clearAllMocks()
  vi.useFakeTimers()
  getSources.mockReset().mockResolvedValue(screens)
  status.mockReset().mockReturnValue('denied')
  ask.mockReset().mockResolvedValue(true)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('screen sources on macOS', () => {
  beforeEach(() => platform('darwin'))

  it('are returned as they are when the permission is there', async () => {
    expect(await screenSources({ types: ['screen'] })).toBe(screens)
    expect(vi.getTimerCount()).toBe(0)
  })

  it.each([
    ['fails', () => Promise.reject(new Error('Failed to get sources.'))],
    ['returns nothing', () => Promise.resolve([])],
    ['never answers', never]
  ])('name the missing permission when getSources %s', async (_name, get) => {
    getSources.mockImplementation(get)
    const r = expect(screenSources({ types: ['screen'] })).rejects.toThrow(MAC_SCREEN_HINT)
    await vi.advanceTimersByTimeAsync(10_000)
    await r
    expect(vi.getTimerCount()).toBe(0)
  })

  it('keep the real error when the permission is granted', async () => {
    status.mockReturnValue('granted')
    getSources.mockRejectedValue(new Error('Failed to get sources.'))
    await expect(screenSources({ types: ['screen'] })).rejects.toThrow('Failed to get sources.')
  })
})

describe('permissions on macOS', () => {
  beforeEach(() => platform('darwin'))

  it('are reported per kind', () => {
    status.mockImplementation((k: string) => (k === 'microphone' ? 'granted' : 'denied'))
    expect(mediaAccess()).toEqual({ gated: true, microphone: 'granted', screen: 'denied' })
  })

  it('ask for the microphone through the system prompt, once', async () => {
    status.mockReturnValue('not-determined')
    expect(await ensureMicrophone()).toBe(true)
    expect(ask).toHaveBeenCalledWith('microphone')
    ask.mockResolvedValue(false)
    expect(await ensureMicrophone()).toBe(false)
    status.mockReturnValue('granted')
    ask.mockClear()
    expect(await ensureMicrophone()).toBe(true)
    expect(ask).not.toHaveBeenCalled()
  })

  it('open the right settings pane, after the app has asked once', async () => {
    getSources.mockRejectedValue(new Error('Failed to get sources.'))
    await openPrivacyPane('screen')
    expect(getSources).toHaveBeenCalledOnce()
    expect(electron.shell.openExternal).toHaveBeenLastCalledWith(expect.stringContaining('Privacy_ScreenCapture'))
    await openPrivacyPane('microphone')
    expect(electron.shell.openExternal).toHaveBeenLastCalledWith(expect.stringContaining('Privacy_Microphone'))
    await openPrivacyPane('toString' as never)
    expect(electron.shell.openExternal).toHaveBeenCalledTimes(2)
  })
})

describe('permissions on Windows', () => {
  beforeEach(() => platform('win32'))

  it('are never asked for or checked', async () => {
    expect(mediaAccess()).toEqual({ gated: false, microphone: 'granted', screen: 'granted' })
    expect(await ensureMicrophone()).toBe(true)
    await openPrivacyPane('screen')
    expect(status).not.toHaveBeenCalled()
    expect(ask).not.toHaveBeenCalled()
    expect(electron.shell.openExternal).not.toHaveBeenCalled()
  })

  it('leave getSources alone: same options, same answer, no timer', async () => {
    const options = { types: ['screen' as const] }
    getSources.mockResolvedValueOnce([])
    expect(await screenSources(options)).toEqual([])
    expect(getSources).toHaveBeenCalledWith(options)
    getSources.mockRejectedValueOnce(new Error('Failed to get sources.'))
    await expect(screenSources(options)).rejects.toThrow('Failed to get sources.')
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('capturing the other person', () => {
  const opts: CaptureOptions = { sessionId: 's', micDeviceId: null, systemDeviceId: 'sonar-chat', captureMic: false, captureSystem: true }
  const getDisplayMedia = vi.fn()
  const getUserMedia = vi.fn()
  const access = vi.mocked(api.media.access)
  let readyState: 'live' | 'ended'
  let end: () => void
  let stopped: number
  let capture: CaptureController

  const stream = () => {
    const track = {
      label: 'System audio',
      readyState,
      getSettings: () => ({ deviceId: 'system' }),
      addEventListener: (_e: string, cb: () => void) => {
        end = cb
      },
      stop: () => void stopped++
    }
    return { getAudioTracks: () => [track], getVideoTracks: () => [], getTracks: () => [track], removeTrack: () => {} }
  }
  const last = () => vi.mocked(km.sendAudioStatus).mock.calls.at(-1)![0] as { state: string; k: string; v?: Record<string, string> }
  const all = () => JSON.stringify(vi.mocked(km.sendAudioStatus).mock.calls)

  beforeEach(() => {
    readyState = 'live'
    stopped = 0
    capture = new CaptureController()
    access.mockReset().mockResolvedValue({ gated: true, microphone: 'granted', screen: 'granted' })
    getDisplayMedia.mockReset().mockImplementation(async () => stream())
    getUserMedia.mockReset().mockImplementation(async () => stream())
    vi.mocked(api.systemAudio.start).mockReset().mockResolvedValue({ failed: 'helper_missing' })
    vi.stubGlobal('navigator', {
      mediaDevices: { getUserMedia, getDisplayMedia, enumerateDevices: async () => [], addEventListener: () => {}, removeEventListener: () => {} }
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
  afterEach(() => capture.stop())

  it('on macOS ignores a saved Windows device and never mentions the helper or Windows', async () => {
    platform('darwin')
    await capture.start(opts)
    expect(api.systemAudio.start).not.toHaveBeenCalled()
    expect(getDisplayMedia).toHaveBeenCalledOnce()
    expect(last()).toMatchObject({ state: 'ok', k: 'звук вывода по умолчанию (loopback)' })
    const probe = probeLevel('remote', 'sonar-chat', 100)
    await vi.advanceTimersByTimeAsync(200)
    expect((await probe).fallback).toBeNull()
    expect(api.systemAudio.start).not.toHaveBeenCalled()
    expect(all()).not.toMatch(/Windows|loopback\.exe/)
  })

  it('on macOS says which permission is missing', async () => {
    platform('darwin')
    access.mockResolvedValue({ gated: true, microphone: 'denied', screen: 'denied' })
    getDisplayMedia.mockRejectedValue(new Error('Permission denied'))
    getUserMedia.mockRejectedValue(new Error('Permission denied'))
    await capture.start({ ...opts, captureMic: true })
    const calls = vi.mocked(km.sendAudioStatus).mock.calls.map(([m]) => (m as { v?: { msg: string } }).v?.msg)
    expect(calls).toEqual([MAC_MIC_HINT, MAC_SCREEN_HINT])
    await expect(probeLevel('remote', null, 10)).rejects.toThrow(MAC_SCREEN_HINT)
    await expect(probeLevel('user', null, 10)).rejects.toThrow(MAC_MIC_HINT)
  })

  it('on macOS keeps the real error when the permission is there', async () => {
    platform('darwin')
    getDisplayMedia.mockRejectedValue(new Error('NotReadableError'))
    await capture.start(opts)
    expect(last()).toMatchObject({ state: 'error', v: { msg: 'NotReadableError' } })
  })

  it('on macOS does not take an already ended track for working audio', async () => {
    platform('darwin')
    readyState = 'ended'
    await capture.start(opts)
    expect(last()).toMatchObject({ state: 'error', v: { msg: MAC_AUDIO_HINT } })
    expect(stopped).toBeGreaterThan(0)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('on macOS stops reconnecting a stream macOS keeps cutting off, and says why', async () => {
    platform('darwin')
    await capture.start(opts)
    for (let i = 0; i <= EARLY_ENDS; i++) {
      end()
      await vi.advanceTimersByTimeAsync(1000)
    }
    expect(last()).toMatchObject({ state: 'error', v: { msg: MAC_AUDIO_HINT } })
  })

  it('on Windows still goes through the helper first and falls back as before', async () => {
    platform('win32')
    await capture.start(opts)
    expect(api.systemAudio.start).toHaveBeenCalledWith(expect.any(String), 'sonar-chat')
    expect(last()).toMatchObject({ state: 'warn', k: 'слышен весь звук Windows, потому что {why}' })
    expect(access).not.toHaveBeenCalled()
  })

  it('on Windows errors and ended streams are reported as before', async () => {
    platform('win32')
    await capture.start({ ...opts, systemDeviceId: null })
    end()
    await vi.advanceTimersByTimeAsync(0)
    expect(last()).toMatchObject({ state: 'warn', k: '{why} — переподключаюсь…', v: { why: 'устройство отключено' } })
    await vi.advanceTimersByTimeAsync(1000)
    getDisplayMedia.mockRejectedValue(new Error('Permission denied'))
    await capture.start({ ...opts, systemDeviceId: null })
    expect(last()).toMatchObject({ state: 'error', v: { msg: 'Permission denied' } })
    expect(access).not.toHaveBeenCalled()
  })
})
