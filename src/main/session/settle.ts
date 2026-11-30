import type { Source } from '@shared/types'

export const CUT_ACK_MS = 300
// Only for a stuck recognizer: on a busy CPU a partial in progress and the final itself took 5.6 s together (base model).
export const SETTLE_MS = 15_000

export interface SettleDeps {
  /** Asks the capture window to cut the phrase being spoken; false when there is no window to ask. */
  cut(id: number, sources: Source[]): boolean
  /** Resolves once the finals received so far from these sources have been transcribed. */
  transcribed(sources: Source[]): Promise<void>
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

  async settle(sources: Source[]): Promise<void> {
    const id = ++this.lastId
    const cut = new Promise<void>((resolve) => {
      this.waiting = { id, done: resolve }
      if (!this.d.cut(id, sources)) resolve()
    })
    await within(CUT_ACK_MS, cut)
    await within(SETTLE_MS, this.d.transcribed(sources))
  }
}

async function within(ms: number, p: Promise<void>): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const limit = new Promise<void>((resolve) => (timer = setTimeout(resolve, ms)))
  try {
    await Promise.race([p, limit])
  } finally {
    clearTimeout(timer)
  }
}
