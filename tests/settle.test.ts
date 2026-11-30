import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CUT_ACK_MS, SETTLE_MS, SpeechSettler, type SettleDeps } from '../src/main/session/settle'

describe('SpeechSettler', () => {
  beforeEach(() => void vi.useFakeTimers())
  afterEach(() => void vi.useRealTimers())

  function setup(over: Partial<SettleDeps> = {}) {
    const steps: string[] = []
    let transcribe = () => {}
    const d: SettleDeps = {
      cut: (id, sources) => (steps.push(`cut ${id} ${sources}`), true),
      transcribed: (sources) => (steps.push(`transcribe ${sources}`), new Promise<void>((r) => (transcribe = r))),
      ...over
    }
    const settler = new SpeechSettler(d)
    const settle = () => settler.settle(['remote']).then(() => steps.push('settled'))
    return { settler, steps, settle, transcribe: () => transcribe() }
  }
  const tick = (ms = 0) => vi.advanceTimersByTimeAsync(ms)

  it('cuts the phrase, then waits for its transcript', async () => {
    const { settler, steps, settle, transcribe } = setup()
    void settle()
    await tick(50)
    expect(steps).toEqual(['cut 1 remote'])
    settler.acknowledge(1)
    await tick(50)
    expect(steps).toEqual(['cut 1 remote', 'transcribe remote'])
    transcribe()
    await tick()
    expect(steps.at(-1)).toBe('settled')
    expect(vi.getTimerCount()).toBe(0)
  })

  it('is instant when nothing is being spoken', async () => {
    const { settler, settle, steps } = setup({ transcribed: () => Promise.resolve() })
    void settle()
    settler.acknowledge(1)
    await tick()
    expect(steps).toEqual(['cut 1 remote', 'settled'])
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
    settler.acknowledge(1)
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
    settler.acknowledge(1)
    await tick(10)
    expect(steps).toEqual(['cut 1 remote', 'settled', 'cut 2 remote'])
    settler.acknowledge(2)
    await tick()
    expect(steps.at(-1)).toBe('settled')
  })
})
