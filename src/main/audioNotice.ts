import { SYSTEM_FALLBACK, SYSTEM_FALLBACK_NOTICE } from '@shared/loopback'
import { tMsg } from '@shared/i18n'
import type { AppSnapshot } from '@shared/types'

interface Sessions {
  snap: Pick<AppSnapshot, 'sessionId' | 'notice'>
  notice(text: string | null): void
  /** Called whenever a session ends: stop, panic, or a start over a running one. */
  onStop(cb: () => void): void
}

/**
 * The dashboard is minimised during a call, so a fallback to all Windows audio has to reach the overlay too: it shows
 * snap.notice. I say it once per session however many times the stream reconnects or the status is repeated.
 */
export function fallbackNotifier(sessions: Sessions): (m: { source: string; state: string; k: string; v?: Record<string, string | number> }) => void {
  let shownFor: string | null = null
  let text: string | null = null

  const drop = (): void => {
    if (text !== null) {
      const cur = sessions.snap.notice
      // Only my own text goes; a notice that arrived after it is somebody else's.
      if (cur === text) sessions.notice(null)
      else if (cur?.endsWith(text)) sessions.notice(cur.slice(0, -text.length).trimEnd() || null)
    }
    text = null
    shownFor = null
  }

  // The renderer sends no status when capture stops, so the end of the session is what lifts my warning.
  sessions.onStop(drop)

  return (m) => {
    if (m.source === 'user') return
    const id = sessions.snap.sessionId
    if (m.k === SYSTEM_FALLBACK) {
      if (!id || shownFor === id) return
      shownFor = id
      text = tMsg(SYSTEM_FALLBACK_NOTICE, m.v)
      // A notice already on screen is not replaced: mine goes after it, and nothing is lost.
      const cur = sessions.snap.notice
      sessions.notice(cur ? `${cur} ${text}` : text)
    } else if (m.state === 'ok' || m.state === 'off') {
      // The selected device (or no capture at all) again: the warning no longer holds.
      drop()
    }
  }
}
