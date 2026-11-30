import { beforeEach, describe, expect, it } from 'vitest'
import { fallbackNotifier } from '../src/main/audioNotice'
import { setLang } from '../src/shared/i18n'
import { LOOPBACK_REASON, SYSTEM_FALLBACK } from '../src/shared/loopback'

const fallback = { source: 'remote' as const, state: 'warn', k: SYSTEM_FALLBACK, v: { why: LOOPBACK_REASON.helper_failed } }
const reconnecting = { source: 'remote' as const, state: 'warn', k: '{why} — переподключаюсь…', v: { why: 'x' } }

let snap: { sessionId: string | null; notice: string | null }
let writes: (string | null)[]
let notify: ReturnType<typeof fallbackNotifier>
let stopCbs: (() => void)[]
/** What SessionManager.stop() does at its end: the session id is gone, then the listeners run. */
const stopSession = (): void => {
  snap.sessionId = null
  for (const cb of stopCbs) cb()
}

beforeEach(() => {
  setLang('en')
  snap = { sessionId: 's1', notice: null }
  writes = []
  stopCbs = []
  notify = fallbackNotifier({
    snap,
    onStop: (cb) => stopCbs.push(cb),
    notice: (text) => {
      snap.notice = text
      writes.push(text)
    }
  })
})

describe('the overlay notice about all Windows audio', () => {
  it('says that ALL Windows audio is captured, and why, in the UI language', () => {
    notify(fallback)
    expect(snap.notice).toContain('ALL Windows audio is being captured')
    expect(snap.notice).toContain('the helper loopback.exe does not start or has failed')
    setLang('ru')
    const again = fallbackNotifier({ snap: { sessionId: 's9', notice: null }, onStop: () => {}, notice: (t) => (snap.notice = t) })
    again(fallback)
    expect(snap.notice).toContain('Захватывается ВЕСЬ звук Windows')
    expect(snap.notice).toContain('помощник loopback.exe не запускается')
  })

  it('is shown once per session, however often the status is repeated or the stream reconnects', () => {
    notify(fallback)
    notify(reconnecting)
    notify(fallback)
    notify(fallback)
    expect(writes).toHaveLength(1)
  })

  it('is shown again for the next session', () => {
    notify(fallback)
    snap.sessionId = 's2'
    snap.notice = null
    notify(fallback)
    expect(writes).toHaveLength(2)
    expect(snap.notice).not.toBeNull()
  })

  it('stays out of the way outside a session and for the microphone', () => {
    snap.sessionId = null
    notify(fallback)
    snap.sessionId = 's1'
    notify({ ...fallback, source: 'user' })
    expect(writes).toEqual([])
  })

  it('keeps a notice that is already shown and adds to it', () => {
    snap.notice = 'Snapshot not sent'
    notify(fallback)
    expect(snap.notice?.startsWith('Snapshot not sent ')).toBe(true)
    expect(snap.notice).toContain('ALL Windows audio')
    notify({ source: 'remote', state: 'ok', k: 'Sonar Chat' })
    expect(snap.notice).toBe('Snapshot not sent')
  })

  it('goes when the selected device is captured again, and comes back for a new fallback', () => {
    notify(fallback)
    notify({ source: 'remote', state: 'ok', k: 'Sonar Chat' })
    expect(snap.notice).toBeNull()
    notify(fallback)
    expect(snap.notice).toContain('ALL Windows audio')
  })

  it('does not erase a different notice that replaced it', () => {
    notify(fallback)
    snap.notice = 'Another message'
    notify({ source: 'remote', state: 'ok', k: 'Sonar Chat' })
    expect(snap.notice).toBe('Another message')
  })

  it('goes when the session stops, so the overlay and the dashboard do not keep a false warning', () => {
    notify(fallback)
    stopSession()
    expect(snap.notice).toBeNull()
  })

  it('on stop takes away only its own text and leaves the neighbour', () => {
    snap.notice = 'Snapshot not sent'
    notify(fallback)
    stopSession()
    expect(snap.notice).toBe('Snapshot not sent')
    snap.notice = 'Another message'
    notify(fallback)
    snap.notice = 'Replaced by something else'
    stopSession()
    expect(snap.notice).toBe('Replaced by something else')
  })

  it('after a stop the next session shows the warning again', () => {
    notify(fallback)
    stopSession()
    snap.sessionId = 's2'
    notify(fallback)
    expect(snap.notice).toContain('ALL Windows audio')
    expect(writes).toHaveLength(3)
  })
})
