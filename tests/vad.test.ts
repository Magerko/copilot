import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { DEFAULT_COORDINATOR, QuestionCoordinator } from '../src/main/session/coordinator'
import type { Utterance, VadConfig } from '../src/renderer/lib/audio'

// audio.ts reads the preload bridge at import time; the VAD itself is plain math.
let mod: typeof import('../src/renderer/lib/audio')
beforeAll(async () => {
  ;(globalThis as { window?: unknown }).window = { km: { platform: 'win32' } }
  mod = await import('../src/renderer/lib/audio')
})

const FRAME = 320
const silence = () => new Float32Array(FRAME)
const speech = (i: number) => Float32Array.from({ length: FRAME }, (_, n) => 0.2 * Math.sin((i * FRAME + n) * 0.05))

/** Feeds `speechFrames` of tone, then `silenceFrames` of silence, 20 ms apart; returns what the VAD emitted. */
function run(speechFrames: number, silenceFrames: number, cfg?: VadConfig) {
  const partials: Utterance[] = []
  const finals: { u: Utterance; atFrame: number }[] = []
  let frame = 0
  const vad = new mod.Vad(
    (u) => partials.push(u),
    (u) => finals.push({ u, atFrame: frame }),
    cfg
  )
  for (let i = 0; i < 50; i++, frame++) vad.push(silence(), frame * 20)
  const speechStart = frame
  for (let i = 0; i < speechFrames; i++, frame++) vad.push(speech(i), frame * 20)
  const speechEnd = frame
  for (let i = 0; i < silenceFrames; i++, frame++) vad.push(silence(), frame * 20)
  return { partials, finals, speechStart, speechEnd }
}

describe('VAD partials use a sliding window', () => {
  it('a short utterance is sent whole', () => {
    const { partials } = run(150, 60)
    expect(partials.length).toBeGreaterThan(0)
    for (const p of partials) expect(p.clipped).toBe(false)
  })

  it('a long utterance sends only the last window, and says so', () => {
    const { partials } = run(900, 60)
    const window = mod.VAD.partialWindowFrames * FRAME
    for (const p of partials) expect(p.pcm.length).toBeLessThanOrEqual(window)
    const last = partials.at(-1)!
    expect(last.clipped).toBe(true)
    expect(last.pcm.length).toBe(window)
  })

  it('partial work grows linearly, not quadratically, with the utterance length', () => {
    const total = (n: number) => run(n, 60).partials.reduce((s, p) => s + p.pcm.length, 0)
    const short = total(400)
    const long = total(990)
    // Without the window the 990-frame utterance costs ~(990/400)^2 ≈ 6× the short one; with it, about 2.5×.
    expect(long / short).toBeLessThan(3.5)
  })

  it('a clipped partial is stamped with the start of its window', () => {
    const { partials } = run(900, 60)
    const first = partials[0]
    const last = partials.at(-1)!
    expect(last.id).toBe(first.id)
    expect(last.startAt).toBeGreaterThan(first.startAt)
  })

  it('the final still carries the whole utterance', () => {
    const { finals } = run(900, 60)
    expect(finals).toHaveLength(1)
    // preroll + speech + the part of the hangover that is kept
    expect(finals[0].u.pcm.length).toBeGreaterThan(900 * FRAME)
    expect(finals[0].u.clipped).toBeUndefined()
  })
})

describe('cutting a phrase for answer-now', () => {
  function live(cut: (vad: InstanceType<typeof mod.Vad>, spoken: number) => void) {
    const finals: Utterance[] = []
    const vad = new mod.Vad(
      () => {},
      (u) => finals.push(u)
    )
    let f = 0
    for (let i = 0; i < 50; i++) vad.push(silence(), f++ * 20)
    for (let i = 0; i < 200; i++) {
      vad.push(speech(i), f++ * 20)
      cut(vad, i + 1)
    }
    for (let i = 0; i < 60; i++) vad.push(silence(), f++ * 20)
    return finals
  }

  afterEach(() => void vi.useRealTimers())

  /** Speech, a pause and silence frame by frame, with the state of one cut. */
  function phrase() {
    vi.useFakeTimers()
    const finals: Utterance[] = []
    const vad = new mod.Vad(
      () => {},
      (u) => finals.push(u)
    )
    let f = 0
    const feed = (n: number, make: (i: number) => Float32Array) => {
      for (let i = 0; i < n; i++) vad.push(make(f), f++ * 20)
    }
    const cut = (when: 'pause' | 'now' | 'never') => {
      const c: { done: boolean; cut?: boolean } = { done: false }
      void vad.cut(when).then((cut) => Object.assign(c, { done: true, cut }))
      return c
    }
    feed(50, silence)
    return { vad, finals, talk: (n: number) => feed(n, speech), hush: (n: number) => feed(n, silence), cut }
  }
  const tick = (ms = 0) => vi.advanceTimersByTimeAsync(ms)

  it('tells a phrase cut short from one that was not', async () => {
    const speaking = () => {
      const p = phrase()
      p.talk(50)
      return p
    }
    const results: Record<string, boolean | undefined> = {}
    const check = async (name: string, c: { cut?: boolean }) => {
      await tick()
      results[name] = c.cut
    }
    const a = speaking()
    const waited = a.cut('pause')
    a.hush(mod.CUT_PAUSE_FRAMES)
    await check('at a pause', waited)
    const b = speaking()
    const limited = b.cut('pause')
    await tick(mod.CUT_LIMIT_MS)
    await check('at the limit', limited)
    const c = speaking()
    c.hush(mod.CUT_PAUSE_FRAMES)
    await check('in a pause', c.cut('pause'))
    const d = speaking()
    const hurried = d.cut('pause')
    d.cut('now')
    await check('hurried', hurried)
    const e = speaking()
    const dropped = e.cut('pause')
    e.cut('never')
    await check('dropped', dropped)
    const f = speaking()
    f.hush(60)
    await check('after the phrase', f.cut('pause'))
    const g = phrase()
    g.talk(5)
    const noise = g.cut('pause')
    g.hush(mod.CUT_PAUSE_FRAMES)
    await check('noise', noise)
    expect(results).toEqual({
      'at a pause': true,
      'at the limit': true,
      'in a pause': true,
      hurried: true,
      dropped: false,
      'after the phrase': false,
      noise: false
    })
  })

  it.each([
    [250, true],
    [400, true],
    [800, true],
    [1500, true],
    [2500, false]
  ])('the rest of a phrase cut at a pause of %d ms is its tail: %s', async (pauseMs, isTail) => {
    vi.useFakeTimers()
    const heard: { startMs: number; endMs: number }[] = []
    let f = 0
    const vad = new mod.Vad(
      () => {},
      (u) => heard.push({ startMs: u.startAt, endMs: f * 20 })
    )
    const feed = (n: number, make: (i: number) => Float32Array) => {
      for (let i = 0; i < n; i++, f++) vad.push(make(f), f * 20)
    }
    feed(50, silence)
    feed(50, speech)
    void vad.cut('pause')
    feed(pauseMs / 20, silence)
    feed(50, speech)
    feed(60, silence)
    expect(heard).toHaveLength(2)

    const c = new QuestionCoordinator('s', DEFAULT_COORDINATOR, () => 'id')
    c.onUtterance({ source: 'remote', text: 'Когда вы используете блокировки', ...heard[0] })
    c.manual('hotkey')
    c.phraseCut()
    const d = c.onUtterance({ source: 'remote', text: 'в базе', ...heard[1] }, true, 'tail')
    expect(d.type === 'revise' && d.tail).toBe(isTail)
  })

  it('waits for a 240 ms pause, not for the end of the phrase', async () => {
    const { finals, talk, hush, cut } = phrase()
    talk(50)
    const c = cut('pause')
    talk(20)
    hush(mod.CUT_PAUSE_FRAMES - 1)
    talk(10)
    hush(mod.CUT_PAUSE_FRAMES - 1)
    await tick()
    expect(finals).toHaveLength(0)
    expect(c.done).toBe(false)
    hush(1)
    await tick()
    expect(finals).toHaveLength(1)
    expect(c.done).toBe(true)
    expect(vi.getTimerCount()).toBe(0)
    // Only this phrase: the next one ends by itself again.
    talk(50)
    hush(mod.CUT_PAUSE_FRAMES + 5)
    expect(finals).toHaveLength(1)
  })

  it('cuts speech without pauses after the limit, even if the frames stop', async () => {
    const { finals, talk, cut } = phrase()
    talk(50)
    const c = cut('pause')
    await tick(mod.CUT_LIMIT_MS - 1)
    expect(finals).toHaveLength(0)
    await tick(1)
    expect(finals).toHaveLength(1)
    expect(c.done).toBe(true)
  })

  it('is immediate without speech and in a pause', async () => {
    const { finals, talk, hush, cut } = phrase()
    const quiet = cut('pause')
    await tick()
    expect(quiet.done).toBe(true)
    talk(50)
    hush(mod.CUT_PAUSE_FRAMES)
    const c = cut('pause')
    await tick()
    expect(c.done).toBe(true)
    expect(finals).toHaveLength(1)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('a phrase that has only just begun is waited for too', async () => {
    const { finals, talk, hush, cut } = phrase()
    talk(8)
    const c = cut('pause')
    talk(60)
    hush(mod.CUT_PAUSE_FRAMES)
    await tick()
    expect(c.done).toBe(true)
    expect(finals).toHaveLength(1)
  })

  it('a noise too short to be a phrase ends the wait at its pause', async () => {
    const { finals, talk, hush, cut } = phrase()
    talk(5)
    const c = cut('pause')
    hush(mod.CUT_PAUSE_FRAMES)
    await tick()
    expect(c.done).toBe(true)
    expect(finals).toHaveLength(0)
  })

  it('a phrase that ends by itself ends the wait', async () => {
    const { vad, finals, talk, cut } = phrase()
    talk(50)
    const c = cut('pause')
    vad.flush()
    await tick()
    expect(c.done).toBe(true)
    expect(finals).toHaveLength(1)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('a second cut «now» ends the wait, «never» lets the phrase go on', async () => {
    const a = phrase()
    a.talk(50)
    const first = a.cut('pause')
    const now = a.cut('now')
    await tick()
    expect([first.done, now.done, a.finals.length]).toEqual([true, true, 1])

    const b = phrase()
    b.talk(50)
    const c = b.cut('pause')
    b.cut('never')
    await tick(mod.CUT_LIMIT_MS)
    b.hush(mod.CUT_PAUSE_FRAMES + 5)
    expect(c.done).toBe(true)
    expect(b.finals).toHaveLength(0)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('emits what has been said and goes on with the rest, losing nothing', () => {
    const whole = live(() => {})
    const finals = live((vad, spoken) => spoken === 100 && vad.cut('now'))
    expect(finals).toHaveLength(2)
    expect(finals[0].id).not.toBe(finals[1].id)
    expect(finals[0].pcm.length + finals[1].pcm.length).toBe(whole[0].pcm.length)
    const end = finals[0].startAt + finals[0].pcm.length / 16
    expect(Math.abs(finals[1].startAt - end)).toBeLessThan(100)
  })

  it('leaves a phrase that has only just begun alone', () => {
    const finals = live((vad, spoken) => spoken === 8 && vad.cut('now'))
    expect(finals).toHaveLength(1)
    expect(finals[0].pcm.length).toBe(live(() => {})[0].pcm.length)
  })

  it('a repeated cut does nothing more', () => {
    const finals = live((vad, spoken) => {
      if (spoken === 100) for (let i = 0; i < 3; i++) void vad.cut('now')
    })
    expect(finals).toHaveLength(2)
  })
})

describe('end of speech setting', () => {
  it('keeps the original 700 ms hangover by default', () => {
    expect(mod.vadConfig().hangoverFrames).toBe(35)
    expect(mod.vadConfig('reliable')).toEqual(mod.VAD)
    const { finals, speechEnd } = run(150, 60)
    expect(finals[0].atFrame - speechEnd).toBe(34)
  })

  it('fast ends the phrase after 400 ms of silence', () => {
    const { finals, speechEnd } = run(150, 60, mod.vadConfig('fast'))
    expect(finals).toHaveLength(1)
    expect(finals[0].atFrame - speechEnd).toBe(19)
  })

  it('a 500 ms pause splits the phrase only in fast mode', () => {
    const phrase = (cfg: VadConfig) => {
      const finals: Utterance[] = []
      const vad = new mod.Vad(
        () => {},
        (u) => finals.push(u),
        cfg
      )
      let f = 0
      for (let i = 0; i < 50; i++) vad.push(silence(), f++ * 20)
      for (let i = 0; i < 100; i++) vad.push(speech(i), f++ * 20)
      for (let i = 0; i < 25; i++) vad.push(silence(), f++ * 20)
      for (let i = 0; i < 100; i++) vad.push(speech(i), f++ * 20)
      for (let i = 0; i < 60; i++) vad.push(silence(), f++ * 20)
      return finals.length
    }
    expect(phrase(mod.vadConfig('reliable'))).toBe(1)
    expect(phrase(mod.vadConfig('fast'))).toBe(2)
  })
})
