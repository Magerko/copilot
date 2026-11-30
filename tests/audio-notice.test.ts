import { beforeEach, describe, expect, it } from 'vitest'
import { fallbackNotifier } from '../src/main/audioNotice'
import { setLang, tMsg, UI_LANGS } from '../src/shared/i18n'
import { LOOPBACK_REASON, SYSTEM_FALLBACK } from '../src/shared/loopback'
import type { StatusMsg } from '../src/shared/types'

const fallback = { source: 'remote' as const, state: 'warn', k: SYSTEM_FALLBACK, v: { why: LOOPBACK_REASON.helper_failed } }
const reconnecting = { source: 'remote' as const, state: 'warn', k: '{why} — переподключаюсь…', v: { why: 'x' } }
const ok = { source: 'remote' as const, state: 'ok', k: 'Sonar Chat' }

let snap: { sessionId: string | null }
let writes: (StatusMsg | null)[]
let notify: ReturnType<typeof fallbackNotifier>
let stopCbs: (() => void)[]
const shown = () => {
  const m = writes.at(-1)
  return m ? tMsg(m.k, m.v) : null
}
/** What SessionManager.stop() does at its end: the session id is gone, then the listeners run. */
const stopSession = (): void => {
  snap.sessionId = null
  for (const cb of stopCbs) cb()
}

beforeEach(() => {
  setLang('en')
  snap = { sessionId: 's1' }
  writes = []
  stopCbs = []
  notify = fallbackNotifier({ snap, onStop: (cb) => stopCbs.push(cb), warn: (m) => writes.push(m) })
})

describe('the overlay warning about a selected device that is gone', () => {
  const gone = { source: 'remote' as const, state: 'error', k: 'звук собеседника недоступен: {msg}', v: { msg: LOOPBACK_REASON.device } }
  const unplugged = { source: 'remote' as const, state: 'warn', k: '{why} — переподключаюсь…', v: { why: 'устройство отключено' } }
  const back = { ...unplugged, v: { why: 'устройство подключено' } }

  it('appears once when the device goes and leaves when it is captured again', () => {
    notify(ok)
    notify(unplugged)
    expect(shown()).toBeNull()
    notify(gone)
    notify(gone)
    expect(shown()).toContain('the selected playback device is unavailable')
    notify(back)
    expect(writes).toHaveLength(1)
    notify(ok)
    expect(shown()).toBeNull()
  })

  it('is there from the start when the device is missing already, in every language', () => {
    notify(gone)
    const texts = UI_LANGS.map((l) => (setLang(l), shown()))
    expect(new Set(texts).size).toBe(4)
    expect(texts).toContain(
      'Собеседника не слышно: выбранное устройство воспроизведения недоступно. Подключите его, и звук вернётся сам; другое устройство из «Настройки → Речь и звук» включится со следующей сессии.'
    )
  })

  it('leaves on pause and with the session, and stays out of the way outside one and for the microphone', () => {
    notify(gone)
    notify({ source: 'remote', state: 'off', k: 'пауза' })
    expect(shown()).toBeNull()
    notify(gone)
    stopSession()
    expect(shown()).toBeNull()
    const before = writes.length
    notify(gone)
    snap.sessionId = 's2'
    notify({ ...gone, source: 'user' as never })
    expect(writes).toHaveLength(before)
  })

  it('takes over from the fallback and back', () => {
    notify(fallback)
    notify(gone)
    expect(shown()).not.toContain('ALL Windows audio')
    expect(shown()).toContain('cannot be heard')
    notify(fallback)
    expect(shown()).toContain('ALL Windows audio')
  })
})

describe('the overlay warning about all Windows audio', () => {
  it('says that ALL Windows audio is captured, and why, in the UI language', () => {
    notify(fallback)
    expect(shown()).toContain('ALL Windows audio is being captured')
    expect(shown()).toContain('the helper loopback.exe does not start or has failed')
    setLang('ru')
    expect(shown()).toContain('Захватывается ВЕСЬ звук Windows')
    expect(shown()).toContain('помощник loopback.exe не запускается')
  })

  it('is set once, however often the status is repeated or the stream reconnects', () => {
    notify(fallback)
    notify(reconnecting)
    notify(fallback)
    notify(fallback)
    expect(writes).toHaveLength(1)
  })

  it('follows the reason when it changes', () => {
    notify(fallback)
    notify({ ...fallback, v: { why: 'другая причина' } })
    expect(shown()).toContain('другая причина')
    expect(shown()).not.toContain('loopback.exe')
  })

  it('does not say that everything is captured once nothing is', () => {
    const error = { source: 'remote' as const, state: 'error', k: 'звук собеседника недоступен: {msg}', v: { msg: 'boom' } }
    notify(fallback)
    notify(error)
    expect(shown()).not.toContain('ALL Windows audio')
    expect(shown()).toContain('boom')
    notify(fallback)
    expect(shown()).toContain('ALL Windows audio')
    notify(error)
    stopSession()
    expect(shown()).toBeNull()
  })

  it('an error without a fallback is not its business', () => {
    notify({ source: 'remote', state: 'error', k: 'звук собеседника недоступен: {msg}', v: { msg: 'boom' } })
    expect(writes).toEqual([])
  })

  it('stays out of the way outside a session and for the microphone', () => {
    snap.sessionId = null
    notify(fallback)
    snap.sessionId = 's1'
    notify({ ...fallback, source: 'user' })
    expect(writes).toEqual([])
  })

  it('goes when the selected device is captured again, and comes back for a new fallback', () => {
    notify(fallback)
    notify(ok)
    expect(shown()).toBeNull()
    notify(ok)
    expect(writes).toHaveLength(2)
    notify(fallback)
    expect(shown()).toContain('ALL Windows audio')
  })

  it('goes when the session stops, and the next one shows it again', () => {
    notify(fallback)
    stopSession()
    expect(shown()).toBeNull()
    snap.sessionId = 's2'
    notify(fallback)
    expect(shown()).toContain('ALL Windows audio')
  })
})
