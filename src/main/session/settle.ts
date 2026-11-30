import type { CutWhen, Source } from '@shared/types'

/** The capture window waits up to CUT_LIMIT_MS for a pause; past that it is stuck. */
export const CUT_ACK_MS = 2000
// Only for a stuck recognizer: on a busy CPU a partial in progress and the final itself took 5.6 s together (base model).
export const SETTLE_MS = 15_000

export interface SettleDeps {
  /** Asks the capture window to cut the phrase being spoken; false when there is no window to ask. */
  cut(id: number, sources: Source[], when: CutWhen): boolean
  /** Resolves once the finals received so far from these sources have been transcribed. */
  transcribed(sources: Source[]): Promise<void>
}

export interface SpeechWait {
  /** Resolves when the phrase has been transcribed, or the wait ran out or was cancelled; never rejects. */
  done: Promise<void>
  /** Cuts the phrase right away instead of at its next pause. */
  hurry(): void
  cancel(): void
}

/** Both waits are bounded: a stuck window or recognizer must not swallow the key press. */
export class SpeechSettler {
  private lastId = 0
  private waiting: { id: number; done: () => void } | null = null

  constructor(private d: SettleDeps) {}

  /** The audio of the cut phrase is sent on the same ordered channel just before this. */
  acknowledge(id: number): void {
    if (this.waiting?.id === id) this.waiting.done()
  }

  settle(sources: Source[]): SpeechWait {
    const id = ++this.lastId
    let cutting = true
    let cancel = () => {}
    const cancelled = new Promise<void>((resolve) => (cancel = resolve))
    const cut = new Promise<void>((resolve) => {
      this.waiting = { id, done: resolve }
      if (!this.d.cut(id, sources, 'pause')) resolve()
    })
    const run = async () => {
      await within(CUT_ACK_MS, cut, cancelled)
      cutting = false
      await within(SETTLE_MS, this.d.transcribed(sources), cancelled)
    }
    return {
      done: run().catch(() => {}),
      hurry: () => {
        if (cutting) this.d.cut(id, sources, 'now')
      },
      cancel: () => {
        if (cutting) this.d.cut(id, sources, 'never')
        cutting = false
        cancel()
      }
    }
  }
}

async function within(ms: number, ...any: Promise<void>[]): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const limit = new Promise<void>((resolve) => (timer = setTimeout(resolve, ms)))
  try {
    await Promise.race([...any, limit])
  } finally {
    clearTimeout(timer)
  }
}
