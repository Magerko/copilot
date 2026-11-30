import { DEVICE_LOST_NOTICE, LOOPBACK_REASON, SYSTEM_FALLBACK, SYSTEM_FALLBACK_NOTICE } from '@shared/loopback'
import type { AppSnapshot, StatusMsg } from '@shared/types'

interface Sessions {
  snap: Pick<AppSnapshot, 'sessionId'>
  warn(msg: StatusMsg | null): void
  /** Called whenever a session ends: stop, panic, or a start over a running one. */
  onStop(cb: () => void): void
}

/**
 * The dashboard is minimised during a call, so a fallback to all Windows audio and a selected device that is gone have to
 * reach the overlay too. It is a warning of the session, not an ordinary notice: those come and go beside it.
 */
export function fallbackNotifier(sessions: Sessions): (m: StatusMsg & { source: string; state: string }) => void {
  let shown: string | null = null

  const show = (msg: StatusMsg): void => {
    const key = JSON.stringify(msg)
    if (key === shown) return
    shown = key
    sessions.warn(msg)
  }
  const drop = (): void => {
    if (shown !== null) sessions.warn(null)
    shown = null
  }

  // The renderer sends no status when capture stops, so the end of the session is what lifts my warning.
  sessions.onStop(drop)

  return (m) => {
    if (m.source === 'user') return
    if (m.k === SYSTEM_FALLBACK) {
      if (sessions.snap.sessionId) show({ k: SYSTEM_FALLBACK_NOTICE, v: m.v })
    } else if (m.state === 'ok' || m.state === 'off') {
      // The selected device (or no capture at all) again: the warning no longer holds.
      drop()
    } else if (m.state === 'error' && m.v?.msg === LOOPBACK_REASON.device) {
      if (sessions.snap.sessionId) show({ k: DEVICE_LOST_NOTICE })
    } else if (m.state === 'error' && shown !== null) {
      // Nothing is captured any more, and saying that everything is would be false.
      show({ k: m.k, v: m.v })
    }
  }
}
