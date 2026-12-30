import { t, tk, tMsg } from '@shared/i18n'
import { LOOPBACK_REASON, SYSTEM_FALLBACK } from '@shared/loopback'
import { MAC_AUDIO_HINT, MAC_MIC_HINT, MAC_SCREEN_HINT } from '@shared/media'
import type { CutWhen, EndOfSpeech, HelperFailure, LoopbackFailure, Source } from '@shared/types'
import { api, km } from './api'
import { RemotePolicy } from './remotePolicy'

const RATE = 16000
const onMac = () => km.platform === 'darwin'
// The loopback.exe helper is a Windows program; a Mac always captures everything it plays.
const helperDevice = (id: string | null) => (onMac() ? null : id)
// A Mac system audio stream that ends this soon was cut off by macOS, not by a device change.
const MAC_EARLY_END_MS = 3000
const FRAME = 320
const SILENT_FRAME = new Float32Array(FRAME)

// I inline the worklet and load it from a Blob to keep the build single-file and CSP-checked.
const WORKLET = `
class Pcm extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(${FRAME}); this.n = 0 }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0]
    const has = !!(ch && ch.length)
    const len = has ? ch.length : 128
    for (let i = 0; i < len; i++) {
      this.buf[this.n++] = has ? ch[i] : 0
      if (this.n === ${FRAME}) { this.port.postMessage(this.buf.slice(0)); this.n = 0 }
    }
    return true
  }
}
registerProcessor('km-pcm', Pcm)
`
let workletUrl: string | null = null

export interface VadConfig {
  startFrames: number
  hangoverFrames: number
  prerollFrames: number
  maxFrames: number
  partialEveryFrames: number
  /** A partial carries only the last this-many frames, so its cost stays flat however long the speaker talks. */
  partialWindowFrames: number
  minSpeechFrames: number
}

export const VAD: VadConfig = {
  startFrames: 3,
  hangoverFrames: 35,
  prerollFrames: 15,
  maxFrames: 1000,
  partialEveryFrames: 50,
  partialWindowFrames: 400,
  minSpeechFrames: 15
}

// Silence that ends a phrase: 700 ms (the original value) splits fewer questions at a pause; 400 ms answers sooner.
export const HANGOVER_FRAMES: Record<EndOfSpeech, number> = { reliable: 35, fast: 20, patient: 55 }

export function vadConfig(endOfSpeech: EndOfSpeech = 'reliable'): VadConfig {
  return { ...VAD, hangoverFrames: HANGOVER_FRAMES[endOfSpeech] ?? VAD.hangoverFrames }
}

/** Answer-now ends a phrase at a pause this long (240 ms): shorter than the hangover, yet rarely inside a word. */
export const CUT_PAUSE_FRAMES = 12
export const CUT_LIMIT_MS = 1700

export interface Utterance {
  id: string
  startAt: number
  pcm: Int16Array
  /** A partial that holds only the tail of the utterance. */
  clipped?: boolean
}

/** Energy VAD with an adaptive noise floor: cheap, deterministic, good enough to cut turns for whisper. */
export class Vad {
  private noise = 0.003
  private run = 0
  private silence = 0
  private speech = 0
  private frames: Float32Array[] = []
  private preroll: Float32Array[] = []
  private active = false
  private sinceStart = 0
  private startAt = 0
  private id = ''
  private cutting: { done: (cut: boolean) => void; timer: ReturnType<typeof setTimeout> } | null = null

  constructor(
    private onPartial: (u: Utterance) => void,
    private onFinal: (u: Utterance) => void,
    private cfg: VadConfig = VAD
  ) {}

  get isActive(): boolean {
    return this.active
  }

  push(frame: Float32Array, now: number): number {
    let sum = 0
    for (let i = 0; i < frame.length; i++) sum += frame[i] * frame[i]
    const rms = Math.sqrt(sum / frame.length)
    if (!this.active) this.noise = rms < this.noise ? this.noise * 0.9 + rms * 0.1 : this.noise * 0.998 + rms * 0.002
    const startThr = Math.max(0.008, this.noise * 3)
    const keepThr = Math.max(0.005, this.noise * 2)
    if (!this.active) {
      this.preroll.push(frame)
      if (this.preroll.length > this.cfg.prerollFrames) this.preroll.shift()
      this.run = rms > startThr ? this.run + 1 : 0
      if (this.run >= this.cfg.startFrames) {
        this.active = true
        this.frames = [...this.preroll]
        this.preroll = []
        this.speech = this.run
        this.silence = 0
        this.sinceStart = 0
        this.startAt = now - this.frames.length * 20
        this.id = crypto.randomUUID()
      }
      return rms
    }
    this.frames.push(frame)
    this.sinceStart++
    if (rms > keepThr) {
      this.speech++
      this.silence = 0
    } else this.silence++
    if (this.cutting && this.silence >= CUT_PAUSE_FRAMES) this.cutHere()
    else if (this.silence >= this.cfg.hangoverFrames || this.frames.length >= this.cfg.maxFrames) {
      this.finish(this.silence >= this.cfg.hangoverFrames)
    } else if (this.sinceStart % this.cfg.partialEveryFrames === 0 && this.speech >= this.cfg.minSpeechFrames) {
      // Re-sending the whole utterance every second made partial work grow quadratically with its length.
      const skip = Math.max(0, this.frames.length - this.cfg.partialWindowFrames)
      this.onPartial({ id: this.id, startAt: this.startAt + skip * 20, pcm: toInt16(skip ? this.frames.slice(skip) : this.frames), clipped: skip > 0 })
    }
    return rms
  }

  /** I flush on pause/stop so the last words are not lost. */
  flush(): void {
    if (this.active) this.finish(false)
  }

  /** Resolves once the phrase being spoken, if any, has been emitted; true when it was cut short. */
  cut(when: CutWhen): Promise<boolean> {
    if (this.active && (when === 'now' || (when === 'pause' && this.silence >= CUT_PAUSE_FRAMES))) return Promise.resolve(this.cutHere())
    this.endCut(false)
    if (when !== 'pause' || !this.active) return Promise.resolve(false)
    return new Promise((done) => (this.cutting = { done, timer: setTimeout(() => this.cutHere(), CUT_LIMIT_MS) }))
  }

  private cutHere(): boolean {
    // A phrase with too little speech to keep goes on, or its first words would be lost.
    const enough = this.speech >= this.cfg.minSpeechFrames
    if (enough) this.finish(false, true)
    this.endCut(false)
    return enough
  }

  private endCut(cut: boolean): void {
    if (!this.cutting) return
    clearTimeout(this.cutting.timer)
    this.cutting.done(cut)
    this.cutting = null
  }

  private finish(trimTail: boolean, cut = false): void {
    const keep = trimTail ? this.frames.slice(0, this.frames.length - Math.floor(this.cfg.hangoverFrames * 0.6)) : this.frames
    const u = { id: this.id, startAt: this.startAt, pcm: toInt16(keep) }
    const enough = this.speech >= this.cfg.minSpeechFrames
    this.active = false
    this.frames = []
    this.run = 0
    this.speech = 0
    this.silence = 0
    if (enough) this.onFinal(u)
    this.endCut(cut)
  }
}

function toInt16(frames: Float32Array[]): Int16Array {
  const out = new Int16Array(frames.length * FRAME)
  let o = 0
  for (const f of frames) for (let i = 0; i < f.length; i++) out[o++] = Math.max(-32768, Math.min(32767, Math.round(f[i] * 32767)))
  return out
}

interface AudioCapture {
  deviceId: string | null
  label: string
  stop: () => Promise<void>
}

interface Ended {
  why: string
  failed: LoopbackFailure | null
}

type OnFrame = (frame: Float32Array) => void
type OnEnded = (why: string, failed: LoopbackFailure | null) => void

interface Channel extends AudioCapture {
  vad: Vad
  levelTimer: number
  openedAt: number
  /** Set when the stream dies, possibly while open() is still finishing. */
  fate: { ended: Ended | null }
}

class LoopbackStartError extends Error {
  constructor(readonly failed: LoopbackFailure) {
    super(LOOPBACK_REASON[failed])
  }
}

class CancelledError extends Error {}

export interface CaptureOptions {
  sessionId: string
  micDeviceId: string | null
  systemDeviceId: string | null
  captureMic: boolean
  captureSystem: boolean
  endOfSpeech?: EndOfSpeech
}

export class CaptureController {
  private channels: Partial<Record<Source, Channel>> = {}
  private remote = new RemotePolicy(null)
  private opts: CaptureOptions | null = null
  private restarts: Record<Source, number> = { user: 0, remote: 0 }
  private reopening = new Set<Source>()
  private captureVersion = 0
  private active = false
  private outputSig: string | null = null
  private onDeviceChange = () => void this.handleDeviceChange().catch(() => {})

  // Opening and closing take seconds when the helper hangs, so I let every command take effect at once and bump
  // captureVersion; code that wakes up later with an old version must leave the state alone.
  async start(opts: CaptureOptions): Promise<void> {
    const closed = this.stop()
    const version = this.captureVersion
    this.opts = opts
    await closed
    if (version !== this.captureVersion) return
    this.active = true
    this.restarts = { user: 0, remote: 0 }
    this.remote = new RemotePolicy(helperDevice(opts.systemDeviceId))
    if (opts.captureMic) await this.open('user')
    else km.sendAudioStatus({ source: 'user', state: 'off', k: tk('выключен в настройках') })
    if (version !== this.captureVersion) return
    if (opts.captureSystem) await this.open('remote')
    else km.sendAudioStatus({ source: 'remote', state: 'off', k: tk('выключен в настройках') })
    if (version === this.captureVersion) navigator.mediaDevices.addEventListener('devicechange', this.onDeviceChange)
  }

  async pause(): Promise<void> {
    const o = this.opts
    const closed = this.stop()
    const version = this.captureVersion
    this.opts = o
    await closed
    if (version !== this.captureVersion) return
    km.sendAudioStatus({ source: 'user', state: 'off', k: tk('пауза') })
    km.sendAudioStatus({ source: 'remote', state: 'off', k: tk('пауза') })
  }

  async resume(): Promise<void> {
    if (this.opts) await this.start(this.opts)
  }

  async stop(): Promise<void> {
    this.active = false
    this.captureVersion++
    this.opts = null
    this.reopening = new Set()
    navigator.mediaDevices.removeEventListener('devicechange', this.onDeviceChange)
    await Promise.all((Object.keys(this.channels) as Source[]).map((src) => this.close(src, true)))
  }

  async cut(sources: Source[], when: CutWhen): Promise<boolean> {
    const cuts = await Promise.all(sources.map((src) => this.channels[src]?.vad.cut(when)))
    return cuts.includes(true)
  }

  private async open(source: Source): Promise<void> {
    const o = this.opts
    if (!o || !this.active) return
    const version = this.captureVersion
    const policy = this.remote
    const cancelled = () => version !== this.captureVersion
    try {
      const send = (u: Utterance, final: boolean) =>
        km.sendAudio({
          sessionId: o.sessionId,
          utteranceId: u.id,
          source,
          pcm: u.pcm.buffer,
          startAt: u.startAt,
          endAt: Date.now(),
          final,
          clipped: !!u.clipped
        })
      const vad = new Vad(
        (u) => send(u, false),
        (u) => send(u, true),
        vadConfig(o.endOfSpeech)
      )
      let level = 0
      let lastFrameAt = Date.now()
      const onFrame: OnFrame = (frame) => {
        lastFrameAt = Date.now()
        level = Math.max(level * 0.85, vad.push(frame, lastFrameAt))
      }
      const fate: Channel['fate'] = { ended: null }
      const onEnded: OnEnded = (why, failed) => {
        if (fate.ended) return
        fate.ended = { why, failed }
        if (this.channels[source]?.fate === fate) void this.recover(source)
      }
      const capture = source === 'user' ? await openStream('user', o.micDeviceId, onFrame, onEnded) : await openRemote(policy, onFrame, onEnded, cancelled)
      if (cancelled()) {
        await capture.stop()
        return
      }
      const levelTimer = window.setInterval(() => {
        const now = Date.now()
        if (vad.isActive && now - lastFrameAt >= 120) {
          const steps = Math.min(5, Math.floor((now - lastFrameAt) / 20))
          for (let i = 0; i < steps && vad.isActive; i++) {
            lastFrameAt += 20
            level = Math.max(level * 0.85, vad.push(SILENT_FRAME, lastFrameAt))
          }
        }
        km.sendLevel({ source, rms: level })
      }, 100)
      this.channels[source] = { ...capture, vad, levelTimer, openedAt: Date.now(), fate }
      this.restarts[source] = 0
      if (source === 'remote' && !policy.viaHelper) {
        const sig = outputSignature(await navigator.mediaDevices.enumerateDevices())
        if (cancelled()) return
        this.outputSig = sig
      }
      if (fate.ended) void this.recover(source)
      else if (source === 'remote' && policy.fallback)
        km.sendAudioStatus({ source, state: 'warn', k: SYSTEM_FALLBACK, v: { why: LOOPBACK_REASON[policy.fallback] } })
      else km.sendAudioStatus({ source, state: 'ok', k: capture.label })
    } catch (e) {
      if (cancelled()) return
      const msg = e instanceof Error ? e.message : String(e)
      km.sendAudioStatus({
        source,
        state: 'error',
        ...(source === 'user' ? { k: tk('микрофон недоступен: {msg}. Выберите другое устройство в настройках'), v: { msg } } : remoteError(policy, msg))
      })
    }
  }

  /** The stream in this channel has died by itself. */
  private async recover(source: Source): Promise<void> {
    const ch = this.channels[source]
    if (!this.active || !ch?.fate.ended || this.reopening.has(source)) return
    const { why, failed } = ch.fate.ended
    const next = source === 'user' ? 'reopen' : this.remote.ended(failed, Date.now() - ch.openedAt)
    if (next === 'error') {
      km.sendAudioStatus({ source, state: 'error', k: tk('звук собеседника недоступен: {msg}'), v: { msg: why } })
      await this.close(source, true)
    } else await this.reopen(source, next === 'fallback' ? null : why)
  }

  private async close(source: Source, flush: boolean): Promise<void> {
    const ch = this.channels[source]
    if (!ch) return
    delete this.channels[source]
    if (source === 'remote') this.outputSig = null
    if (flush) ch.vad.flush()
    clearInterval(ch.levelTimer)
    await ch.stop()
    km.sendLevel({ source, rms: 0 })
  }

  private async reopen(source: Source, why: string | null): Promise<void> {
    if (!this.opts || !this.active || this.reopening.has(source) || this.restarts[source]++ > 5) return
    const version = this.captureVersion
    const reopening = this.reopening
    reopening.add(source)
    try {
      await this.close(source, true)
      if (version !== this.captureVersion) return
      if (why) {
        km.sendAudioStatus({ source, state: 'warn', k: tk('{why} — переподключаюсь…'), v: { why } })
        await new Promise((r) => setTimeout(r, 500))
      }
      if (version === this.captureVersion) await this.open(source)
    } finally {
      reopening.delete(source)
      if (version === this.captureVersion) void this.recover(source)
    }
  }

  private async handleDeviceChange(): Promise<void> {
    if (!this.opts || !this.active) return
    const version = this.captureVersion
    const devices = await navigator.mediaDevices.enumerateDevices()
    if (!this.opts || version !== this.captureVersion) return
    const mic = this.channels.user
    if (mic) {
      const gone = !devices.some((d) => d.kind === 'audioinput' && d.deviceId === mic.deviceId)
      if (gone || !this.opts.micDeviceId) await this.reopen('user', tk('смена микрофона'))
    }
    if (!this.opts || version !== this.captureVersion) return
    const policy = this.remote
    if (this.opts.captureSystem && policy.viaHelper) {
      // A list that fails says nothing about the device, so it changes nothing here.
      const outputs = await api.systemAudio.devices()
      if (!this.opts || version !== this.captureVersion || !policy.viaHelper) return
      const present = outputs.some((d) => d.id === policy.deviceId)
      policy.devicePresent(present)
      if (present !== !!this.channels.remote) await this.reopen('remote', present ? tk('устройство подключено') : tk('устройство отключено'))
    } else if (this.channels.remote) {
      const sig = outputSignature(devices)
      if (this.outputSig !== null && sig !== this.outputSig) await this.reopen('remote', tk('смена устройства вывода'))
      this.outputSig = sig
    }
  }
}

function outputSignature(devices: MediaDeviceInfo[]): string {
  const outs = devices.filter((d) => d.kind === 'audiooutput')
  const def = outs.find((d) => d.deviceId === 'default')
  return `${def?.groupId ?? ''}|${outs
    .map((d) => d.deviceId)
    .sort()
    .join(',')}`
}

function remoteError(policy: RemotePolicy, msg: string): { k: string; v: Record<string, string> } {
  return policy.fallback
    ? { k: tk('звук собеседника недоступен: {why}, а весь звук Windows захватить не удалось: {msg}'), v: { why: LOOPBACK_REASON[policy.fallback], msg } }
    : { k: tk('звук собеседника недоступен: {msg}'), v: { msg } }
}

/** The selected device through the helper, or all Windows audio when none is selected or the helper does not work. */
async function openRemote(policy: RemotePolicy, onFrame: OnFrame, onEnded: OnEnded, cancelled: () => boolean): Promise<AudioCapture> {
  if (policy.viaHelper) {
    try {
      const capture = await openHelper(policy.deviceId!, onFrame, onEnded)
      policy.helperOpened()
      return capture
    } catch (e) {
      if (cancelled()) throw new CancelledError()
      if (policy.startFailed(e instanceof LoopbackStartError ? e.failed : null) === 'error') throw e
    }
  }
  return openStream('remote', null, onFrame, onEnded)
}

async function openHelper(deviceId: string, onFrame: OnFrame, onEnded: OnEnded): Promise<AudioCapture> {
  const token = crypto.randomUUID()
  const unsubscribe = km.onSystemAudio((message) => {
    if (message.token !== token) return
    if (message.failed) onEnded(LOOPBACK_REASON[message.failed], message.failed)
    else if (message.pcm) onFrame(new Float32Array(message.pcm))
  })
  try {
    const started = await api.systemAudio.start(token, deviceId)
    if ('failed' in started) throw new LoopbackStartError(started.failed)
    return {
      deviceId,
      label: started.label,
      stop: async () => {
        unsubscribe()
        await api.systemAudio.stop(token)
      }
    }
  } catch (e) {
    unsubscribe()
    throw e
  }
}

function requestStream(source: Source, deviceId: string | null): Promise<MediaStream> {
  return source === 'user'
    ? navigator.mediaDevices.getUserMedia({
        audio: {
          deviceId: deviceId ? { exact: deviceId } : undefined,
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      })
    : navigator.mediaDevices.getDisplayMedia({ audio: true, video: true })
}

/** On a Mac without the permission Chromium only says NotAllowed, or hands over a track that has already ended. */
async function requestMacStream(source: Source, deviceId: string | null): Promise<MediaStream> {
  const stream = await requestStream(source, deviceId).catch(async (e: unknown) => {
    const access = await api.media.access().catch(() => null)
    const granted = source === 'user' ? access?.microphone : access?.screen
    throw granted && granted !== 'granted' ? new Error(source === 'user' ? MAC_MIC_HINT : MAC_SCREEN_HINT) : e
  })
  const tracks = stream.getAudioTracks()
  if (source === 'user' || !tracks.length || tracks.some((track) => track.readyState !== 'ended')) return stream
  for (const track of stream.getTracks()) track.stop()
  throw new Error(MAC_AUDIO_HINT)
}

async function openStream(source: Source, deviceId: string | null, onFrame: OnFrame, onEnded: OnEnded): Promise<AudioCapture> {
  const stream = await (onMac() ? requestMacStream : requestStream)(source, deviceId)
  let ctx: AudioContext | undefined
  try {
    for (const video of stream.getVideoTracks()) {
      video.stop()
      stream.removeTrack(video)
    }
    if (!stream.getAudioTracks().length) throw new Error(tk('система не отдала аудиодорожку'))
    ctx = new AudioContext({ sampleRate: RATE, latencyHint: 'interactive' })
    if (!workletUrl) workletUrl = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }))
    await ctx.audioWorklet.addModule(workletUrl)
    const node = new AudioWorkletNode(ctx, 'km-pcm')
    ctx.createMediaStreamSource(stream).connect(node)
    node.port.onmessage = (e: MessageEvent<Float32Array>) => onFrame(e.data)
    const openedAt = Date.now()
    const ended = () => {
      const cutOff = onMac() && source === 'remote' && Date.now() - openedAt < MAC_EARLY_END_MS
      onEnded(cutOff ? MAC_AUDIO_HINT : tk('устройство отключено'), null)
    }
    for (const track of stream.getAudioTracks()) track.addEventListener('ended', ended)
    return {
      deviceId: stream.getAudioTracks()[0]?.getSettings().deviceId ?? null,
      label: source === 'remote' ? tk('звук вывода по умолчанию (loopback)') : stream.getAudioTracks()[0]?.label || tk('микрофон'),
      stop: async () => {
        node.port.onmessage = null
        for (const track of stream.getTracks()) track.stop()
        await ctx!.close().catch(() => {})
      }
    }
  } catch (e) {
    for (const track of stream.getTracks()) track.stop()
    await ctx?.close().catch(() => {})
    throw e
  }
}

export interface ProbeResult {
  max: number
  /** Set when all Windows audio was probed instead of the selected device. */
  fallback: HelperFailure | null
}

/** The probe opens exactly the same capture backend as a live session, with the same fallback. */
export async function probeLevel(source: Source, deviceId: string | null, ms = 4000, onLevel?: (v: number) => void): Promise<ProbeResult> {
  let max = 0
  let failure: string | null = null
  const onFrame: OnFrame = (frame) => {
    let sum = 0
    for (const sample of frame) sum += sample * sample
    const rms = Math.sqrt(sum / frame.length)
    max = Math.max(max, rms)
    onLevel?.(rms)
  }
  const onEnded: OnEnded = (why) => {
    failure = why
  }
  const policy = new RemotePolicy(source === 'remote' ? helperDevice(deviceId) : null)
  const capture = await (source === 'user' ? openStream('user', deviceId, onFrame, onEnded) : openRemote(policy, onFrame, onEnded, () => false)).catch(
    (e: unknown) => {
      const msg = e instanceof Error ? e.message : String(e)
      if (source === 'user') throw new Error(t(msg))
      const { k, v } = remoteError(policy, msg)
      throw new Error(tMsg(k, v))
    }
  )
  try {
    await new Promise((resolve) => setTimeout(resolve, ms))
    if (failure) throw new Error(t(failure))
    return { max, fallback: policy.fallback }
  } finally {
    await capture.stop()
  }
}
