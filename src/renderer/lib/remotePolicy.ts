import type { HelperFailure, LoopbackFailure } from '@shared/types'

/** How many times a helper that crashed mid-session is started again before all Windows audio takes over. */
export const HELPER_RESTARTS = 2
/** A stream that keeps ending this soon after it opened is given up after EARLY_ENDS reconnects in a row. */
export const STABLE_MS = 10_000
export const EARLY_ENDS = 5

/**
 * Decides where the other person's audio comes from during one capture start. Only a broken helper moves it to all
 * Windows audio: a device that is unplugged or busy is waited for, because it may have been chosen to leave the rest out.
 */
export class RemotePolicy {
  /** Why all Windows audio is captured instead of the selected device; it stays until capture is started again. */
  fallback: HelperFailure | null = null
  private crashes = 0
  private earlyEnds = 0
  private deviceLost = false

  constructor(readonly deviceId: string | null) {}

  get viaHelper(): boolean {
    return !!this.deviceId && !this.fallback
  }

  /** What the device list says about the selected device. */
  devicePresent(present: boolean): void {
    this.deviceLost = !present
  }

  helperOpened(): void {
    this.deviceLost = false
  }

  /** @param failed null for anything that is not a known helper or device failure (a cancelled or rejected request). */
  startFailed(failed: LoopbackFailure | null): 'fallback' | 'error' {
    if (failed === 'device') this.deviceLost = true
    // With the device last seen missing, a helper that breaks now must not turn waiting for it into capturing everything.
    if (!this.viaHelper || !failed || failed === 'device' || this.deviceLost) return 'error'
    this.fallback = failed
    return 'fallback'
  }

  ended(failed: LoopbackFailure | null, livedMs: number): 'reopen' | 'fallback' | 'error' {
    // Same rule as in startFailed: a device last seen missing is waited for, never swapped for all Windows audio.
    if (this.viaHelper && failed && failed !== 'device' && !this.deviceLost) {
      if (++this.crashes <= HELPER_RESTARTS) return 'reopen'
      this.fallback = failed
      return 'fallback'
    }
    if (failed === 'device') this.deviceLost = true
    this.earlyEnds = livedMs < STABLE_MS ? this.earlyEnds + 1 : 0
    return this.earlyEnds > EARLY_ENDS ? 'error' : 'reopen'
  }
}
