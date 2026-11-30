import { beforeAll, describe, expect, it } from 'vitest'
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

  it('emits what has been said and goes on with the rest, losing nothing', () => {
    const whole = live(() => {})
    const finals = live((vad, spoken) => spoken === 100 && vad.cut())
    expect(finals).toHaveLength(2)
    expect(finals[0].id).not.toBe(finals[1].id)
    expect(finals[0].pcm.length + finals[1].pcm.length).toBe(whole[0].pcm.length)
    const end = finals[0].startAt + finals[0].pcm.length / 16
    expect(Math.abs(finals[1].startAt - end)).toBeLessThan(100)
  })

  it('leaves a phrase that has only just begun alone', () => {
    const finals = live((vad, spoken) => spoken === 8 && vad.cut())
    expect(finals).toHaveLength(1)
    expect(finals[0].pcm.length).toBe(live(() => {})[0].pcm.length)
  })

  it('does nothing in silence and on a repeated press', () => {
    const finals = live((vad, spoken) => {
      if (spoken === 100) for (let i = 0; i < 3; i++) vad.cut()
    })
    expect(finals).toHaveLength(2)
    const quiet: Utterance[] = []
    const vad = new mod.Vad(
      () => {},
      (u) => quiet.push(u)
    )
    for (let i = 0; i < 50; i++) vad.push(silence(), i * 20)
    vad.cut()
    expect(quiet).toHaveLength(0)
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
      const vad = new mod.Vad(() => {}, (u) => finals.push(u), cfg)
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
