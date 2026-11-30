import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CUT_ACK_MS, SETTLE_MS, SpeechSettler, type SettleDeps } from '../src/main/session/settle'

describe('SpeechSettler', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  function setup(over: Partial<SettleDeps> = {}) {
    const steps: string[] = []
    let transcribe = () => {}
    const d: SettleDeps = {
      cut: (id, sources, when) => (steps.push(`cut ${id} ${sources} ${when}`), true),
      transcribed: (sources) => (steps.push(`transcribe ${sources}`), new Promise<void>((r) => (transcribe = r))),
      ...over
    }
    const settler = new SpeechSettler(d)
    const settle = () => {
      const wait = settler.settle(['remote'])
      void wait.done.then(() => steps.push('settled'))
      return wait
    }
    return { settler, steps, settle, transcribe: () => transcribe() }
  }
  const tick = (ms = 0) => vi.advanceTimersByTimeAsync(ms)

  it('cuts the phrase, then waits for its transcript', async () => {
    const { settler, steps, settle, transcribe } = setup()
    void settle()
    await tick(50)
    expect(steps).toEqual(['cut 1 remote pause'])
    settler.acknowledge(1, false)
    await tick(50)
    expect(steps).toEqual(['cut 1 remote pause', 'transcribe remote'])
    transcribe()
    await tick()
    expect(steps.at(-1)).toBe('settled')
    expect(vi.getTimerCount()).toBe(0)
  })

  it('tells whether the phrase was cut short', async () => {
    for (const cut of [true, false]) {
      const { settler } = setup({ transcribed: () => Promise.resolve() })
      const { done } = settler.settle(['remote'])
      settler.acknowledge(1, cut)
      expect(await done).toBe(cut)
    }
    const failed = setup({ transcribed: () => Promise.reject(new Error('x')) })
    const { done } = failed.settler.settle(['remote'])
    failed.settler.acknowledge(1, true)
    expect(await done).toBe(true)
    const silent = setup({ transcribed: () => Promise.resolve() })
    const wait = silent.settler.settle(['remote'])
    await tick(CUT_ACK_MS)
    expect(await wait.done).toBe(false)
  })

  it('is instant when nothing is being spoken', async () => {
    const { settler, settle, steps } = setup({ transcribed: () => Promise.resolve() })
    void settle()
    settler.acknowledge(1, false)
    await tick()
    expect(steps).toEqual(['cut 1 remote pause', 'settled'])
  })

  it('a second press cuts at once, and only while the phrase is still spoken', async () => {
    const { settler, settle, steps } = setup()
    const wait = settle()
    wait.hurry()
    expect(steps).toEqual(['cut 1 remote pause', 'cut 1 remote now'])
    settler.acknowledge(1, false)
    await tick()
    wait.hurry()
    expect(steps.at(-1)).toBe('transcribe remote')
  })

  it('a cancelled wait lets the phrase go on and leaves no timers', async () => {
    const { settle, steps } = setup()
    const wait = settle()
    wait.cancel()
    await tick()
    expect(steps).toEqual(['cut 1 remote pause', 'cut 1 remote never', 'transcribe remote', 'settled'])
    wait.hurry()
    wait.cancel()
    expect(steps).toHaveLength(4)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('a wait cancelled during recognition has nothing to take back', async () => {
    const { settler, settle, steps } = setup()
    const wait = settle()
    settler.acknowledge(1, false)
    await tick()
    wait.cancel()
    await tick()
    expect(steps).toEqual(['cut 1 remote pause', 'transcribe remote', 'settled'])
    expect(vi.getTimerCount()).toBe(0)
  })

  it('a recognizer error ends the wait', async () => {
    const { settler, settle, steps } = setup({ transcribed: () => Promise.reject(new Error('x')) })
    void settle()
    settler.acknowledge(1, false)
    await tick()
    expect(steps.at(-1)).toBe('settled')
  })

  it('gives up on a capture window that does not answer', async () => {
    const { settle, steps, transcribe } = setup()
    void settle()
    await tick(CUT_ACK_MS - 1)
    expect(steps).toHaveLength(1)
    await tick(1)
    expect(steps.at(-1)).toBe('transcribe remote')
    transcribe()
    await tick()
    expect(steps.at(-1)).toBe('settled')
  })

  it('gives up on a recognizer that does not answer', async () => {
    const { settler, settle, steps } = setup()
    void settle()
    settler.acknowledge(1, false)
    await tick(SETTLE_MS - 1)
    expect(steps.at(-1)).toBe('transcribe remote')
    await tick(1)
    expect(steps.at(-1)).toBe('settled')
  })

  it('does not wait for a window that is gone', async () => {
    const { settle, steps, transcribe } = setup({ cut: () => false })
    void settle()
    await tick()
    expect(steps).toEqual(['transcribe remote'])
    transcribe()
    await tick()
    expect(steps.at(-1)).toBe('settled')
  })

  it('a late acknowledgement of an earlier press does not count for the next one', async () => {
    const { settler, settle, steps } = setup({ transcribed: () => Promise.resolve() })
    void settle()
    await tick(CUT_ACK_MS)
    void settle()
    settler.acknowledge(1, false)
    await tick(10)
    expect(steps).toEqual(['cut 1 remote pause', 'settled', 'cut 2 remote pause'])
    settler.acknowledge(2, false)
    await tick()
    expect(steps.at(-1)).toBe('settled')
  })
})
