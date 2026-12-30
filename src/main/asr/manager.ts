import { t } from '@shared/i18n'
import type { AsrMode, AsrStatus, Lang, Source, TranscriptSegment } from '@shared/types'
import type { FetchFn } from '../providers/adapter'
import { appError, isRetryable, ProviderError, toAppError } from '../providers/errors'
import { AsrAssets, MAC_INSTALL_HINT, MODELS, type AsrBackend } from './assets'
import { transcribeCloud } from './cloud'
import type { SileroGate } from './silero'
import {
  applyVocabulary,
  connectionLost,
  diagnoseWhisperFailure,
  failure,
  isHallucination,
  normalizeAsrLang,
  stripTags,
  WhisperSidecar,
  type WhisperResult
} from './whisper'

// Silero needs at least this much detected speech in a clip; below it the clip is music/noise/silence and never reaches whisper.
const MIN_SPEECH_S = 0.2

/**
 * How long one request may take before I call the server hung. It only has to catch a hang (a stuck CUDA driver held
 * recognition for undici's default 300 s), not slowness: turbo on CPU with language=auto ran at ~5× real time in spike S2,
 * so a 20 s clip (the VAD maximum) gets 140 s.
 */
export function requestTimeoutMs(audioMs: number): number {
  return Math.round(20_000 + 6 * audioMs)
}

const WARMUP_TIMEOUT_MS = 90_000
const CLOUD_TIMEOUT_MS = 30_000
const RETRY_DELAY_MS = 300

/**
 * Queued final audio above this means the transcript, and every answer built on it, is a minute or more behind the
 * conversation. Then I drop the oldest finals: for a live copilot the current question matters more than a complete
 * transcript of a minute ago, and without a cap the lag on a too-slow model only grows.
 */
export const MAX_BACKLOG_MS = 60_000

export interface AsrJob {
  sessionId: string
  utteranceId: string
  source: Source
  pcm: Int16Array
  startMs: number
  endMs: number
  final: boolean
  /** A partial with only the tail of the utterance (sliding window); its text is shown with a leading ellipsis. */
  clipped?: boolean
}

export interface AsrConfig {
  mode?: AsrMode
  backend: AsrBackend
  model: string
  language: 'auto' | Lang
  vocabulary: string[]
  threads: number
  cloudUrl?: string
  cloudModel?: string
}

export interface AsrEvents {
  segment(seg: TranscriptSegment): void
  status(s: AsrStatus): void
  log(kind: string, data: unknown): void
  notice?(text: string): void
}

const LANGS = new Set(['ru', 'uk', 'en', 'cs'])

const STABLE_MS = 60_000

export type CloudGateResult = { ok: true; apiKey: string | null } | { ok: false; error: string }

export interface AsrManagerOptions {
  idleStopMs?: number
  inUse?: () => boolean
  cloudGate?: () => CloudGateResult
  hasCloudKey?: () => boolean
}

/**
 * I serialize work for the single whisper-server. A partial is superseded by any newer partial or final of the same
 * utterance; finals are dropped only when their backlog exceeds MAX_BACKLOG_MS.
 */
export class AsrManager {
  private sidecar: WhisperSidecar | null = null
  private cloudAbort: AbortController | null = null
  private cloudError: string | null = null
  // One start at a time: the installer, diagnostics and the job queue can all call ensure() at once, and two starts left an orphan server.
  private starting: Promise<boolean> | null = null
  private stableTimer: ReturnType<typeof setTimeout> | undefined
  private idleTimer: ReturnType<typeof setTimeout> | undefined
  private queue: AsrJob[] = []
  private busy = false
  private current: AsrJob | null = null
  private settlers: { left: Set<AsrJob>; resolve: () => void }[] = []
  private warmup: { sc: WhisperSidecar; done: Promise<void> } | null = null
  private dropped = 0
  private lost = 0
  private restarts = 0
  // Grows with every stop(), so whatever was waiting on something then can tell it is no longer wanted.
  private gen = 0
  private disposed = false
  private st: AsrStatus

  constructor(
    private assets: AsrAssets,
    private fetch: FetchFn,
    private cfg: AsrConfig,
    private ev: AsrEvents,
    private silero?: SileroGate,
    private opts: AsrManagerOptions = {}
  ) {
    this.st = { binary: false, model: cfg.model, modelPresent: false, running: false, lastLatencyMs: null, download: null, error: null }
    this.refreshStatus()
  }

  private get isCloud(): boolean {
    return this.cfg.mode === 'cloud'
  }

  get status(): AsrStatus {
    return this.st
  }

  setCloudError(error: string | null): void {
    this.cloudError = error
    this.refreshStatus()
  }

  setConfig(cfg: AsrConfig): void {
    const wasCloud = this.isCloud
    const nextCloud = cfg.mode === 'cloud'
    const restart = !nextCloud && !wasCloud && (cfg.model !== this.cfg.model || cfg.backend !== this.cfg.backend || cfg.threads !== this.cfg.threads)
    const cloudReset = nextCloud !== wasCloud || cfg.cloudUrl !== this.cfg.cloudUrl || cfg.cloudModel !== this.cfg.cloudModel
    this.cfg = cfg
    if (cloudReset) this.cloudError = null
    if (nextCloud && !wasCloud) {
      this.st = { ...this.st, error: null }
      this.halt()
      return
    }
    if (!nextCloud && wasCloud) {
      this.st = { ...this.st, error: null }
      this.refreshStatus()
      if (this.opts.inUse?.()) void this.ensure()
      return
    }
    if (restart && this.sidecar) {
      this.halt()
      void this.ensure()
    }
    this.refreshStatus()
  }

  resetSession(): void {
    this.clearQueue()
    this.dropped = 0
    this.lost = 0
  }

  setDownload(d: AsrStatus['download'], error: string | null = null): void {
    this.st = { ...this.st, download: d, error }
    this.refreshStatus()
  }

  refreshStatus(): void {
    if (this.isCloud) {
      const gate = this.checkCloud()
      const error = !gate.ok ? gate.error : this.cloudError
      this.st = {
        ...this.st,
        mode: 'cloud',
        model: this.cfg.cloudModel?.trim() || 'whisper-large-v3-turbo',
        binary: true,
        modelPresent: true,
        running: !error,
        error,
        cloudHasKey: this.opts.hasCloudKey?.() ?? false
      }
      this.ev.status(this.st)
      return
    }
    this.st = {
      ...this.st,
      mode: 'local',
      model: this.cfg.model,
      binary: !!this.assets.serverPath(this.cfg.backend),
      modelPresent: this.assets.hasModel(this.cfg.model),
      running: !!this.sidecar?.running,
      cloudHasKey: this.opts.hasCloudKey?.() ?? false
    }
    this.ev.status(this.st)
  }

  private checkCloud(): CloudGateResult {
    if (!this.cfg.cloudUrl?.trim() || !this.cfg.cloudModel?.trim()) {
      return { ok: false, error: t('Не заданы адрес или модель облачного STT') }
    }
    return this.opts.cloudGate ? this.opts.cloudGate() : { ok: true, apiKey: null }
  }

  ensure(): Promise<boolean> {
    if (this.disposed) return Promise.resolve(false)
    if (this.isCloud) {
      const gate = this.checkCloud()
      if (gate.ok) this.cloudError = null
      this.refreshStatus()
      return Promise.resolve(gate.ok)
    }
    if (this.starting) return this.starting
    if (this.sidecar?.running) {
      this.touch()
      return Promise.resolve(true)
    }
    const p: Promise<boolean> = this.startSidecar().finally(() => {
      if (this.starting === p) this.starting = null
    })
    this.starting = p
    return p
  }

  private async startSidecar(): Promise<boolean> {
    const server = this.assets.serverPath(this.cfg.backend)
    if (!server || !this.assets.hasModel(this.cfg.model)) {
      this.st = {
        ...this.st,
        error: !server
          ? process.platform === 'darwin'
            ? t(MAC_INSTALL_HINT)
            : t('Не установлен движок распознавания')
          : t('Нет модели {v}', { v: MODELS[this.cfg.model] ? t(MODELS[this.cfg.model].label) : this.cfg.model })
      }
      this.refreshStatus()
      return false
    }
    // I keep a local handle: by the time an await returns, this.sidecar may belong to a newer start or be null.
    const sc: WhisperSidecar = new WhisperSidecar(
      {
        serverPath: server,
        modelPath: this.assets.modelPath(this.cfg.model),
        threads: this.cfg.threads,
        onLog: (line) => {
          if (/error|fail|cuda|gpu/i.test(line)) this.ev.log('asr_log', line)
        },
        onExit: (code) => {
          if (this.sidecar !== sc) return // a server that was replaced or stopped on purpose
          clearTimeout(this.stableTimer)
          const output = sc.recentOutput
          const hint = diagnoseWhisperFailure(code, output)
          this.ev.log('asr_exit', { code, hint, output: output.slice(-6), restarts: this.restarts })
          this.sidecar = null
          this.st = {
            ...this.st,
            error: hint
              ? t('Распознавание остановилось (код {code}): {hint}', { code, hint })
              : t('Распознавание остановилось (код {code}) — перезапуск', { code })
          }
          this.refreshStatus()
          const gen = this.gen
          if (this.restarts++ < 3)
            setTimeout(() => {
              if (gen === this.gen) void this.ensure()
            }, 1000)
        }
      },
      this.fetch
    )
    this.sidecar = sc
    try {
      await sc.start()
      if (this.sidecar !== sc) {
        // stop() or a model switch happened while it was starting: this server is no longer wanted
        sc.stop()
        return false
      }
      this.st = { ...this.st, error: null }
      this.refreshStatus()
      clearTimeout(this.stableTimer)
      this.stableTimer = setTimeout(() => {
        if (this.sidecar === sc && sc.running) this.restarts = 0
      }, STABLE_MS)
      this.touch()
      // GPU builds pay 13–27 s on the first request (spike S2), so I warm it up before the user speaks. Jobs wait for it
      // instead of queueing behind it inside the server, so their own timeout does not include the warm-up.
      this.warmup = {
        sc,
        done: this.request(sc, new Int16Array(16000), this.cfg.language === 'auto' ? 'en' : this.cfg.language, WARMUP_TIMEOUT_MS).then(
          () => {},
          () => {}
        )
      }
      return true
    } catch (e) {
      sc.stop()
      if (this.sidecar !== sc) return false
      const message = e instanceof Error ? e.message : String(e)
      this.ev.log('asr_start_fail', { backend: this.cfg.backend, model: this.cfg.model, message })
      this.sidecar = null
      this.st = { ...this.st, error: message }
      this.refreshStatus()
      return false
    }
  }

  /** Takes the server down with all the work for it; the next ensure() or push() starts it again. */
  stop(): void {
    this.gen++
    this.halt()
  }

  /** The app is quitting: nothing starts the server any more. */
  dispose(): void {
    this.disposed = true
    this.stop()
  }

  private halt(): void {
    clearTimeout(this.stableTimer)
    clearTimeout(this.idleTimer)
    this.cloudAbort?.abort()
    this.cloudAbort = null
    this.sidecar?.stop()
    this.sidecar = null
    this.starting = null
    this.clearQueue()
    this.refreshStatus()
  }

  /** Restarts the idle countdown; when it runs out with no work and nothing holding the server, I stop it. */
  private touch(): void {
    const ms = this.opts.idleStopMs ?? 0
    if (!ms) return
    clearTimeout(this.idleTimer)
    this.idleTimer = setTimeout(() => {
      if (!this.sidecar) return
      if (this.busy || this.queue.length || this.opts.inUse?.()) return this.touch()
      this.ev.log('asr_idle_stop', { idleMs: ms })
      this.stop()
    }, ms)
  }

  push(job: AsrJob): void {
    this.queue = this.queue.filter((j) => j.final || j.utteranceId !== job.utteranceId)
    if (!job.final && this.queue.some((j) => !j.final && j.source === job.source)) {
      this.queue = this.queue.filter((j) => j.final || j.source !== job.source)
    }
    this.queue.push(job)
    this.queue.sort((a, b) => Number(b.final) - Number(a.final))
    this.trimBacklog()
    void this.pump()
  }

  /** Resolves once every final received so far from these sources has been emitted or dropped; partials and later finals don't hold it up. */
  settled(sources: Source[]): Promise<void> {
    const left = new Set([this.current, ...this.queue].filter((j): j is AsrJob => !!j?.final && sources.includes(j.source)))
    if (!left.size) return Promise.resolve()
    return new Promise((resolve) => this.settlers.push({ left, resolve }))
  }

  private release(jobs: AsrJob[]): void {
    this.settlers = this.settlers.filter(({ left, resolve }) => {
      for (const j of jobs) left.delete(j)
      if (!left.size) resolve()
      return left.size > 0
    })
  }

  private clearQueue(): void {
    const jobs = this.queue
    this.queue = []
    this.release(jobs)
  }

  private trimBacklog(): void {
    // The sort above is stable, so finals stay in arrival order at the head of the queue.
    let finals = this.queue.filter((j) => j.final)
    let backlogMs = finals.reduce((n, j) => n + j.pcm.length / 16, 0)
    let dropped = 0
    while (backlogMs > MAX_BACKLOG_MS && finals.length > 1) {
      const old = finals[0]
      finals = finals.slice(1)
      this.queue.splice(this.queue.indexOf(old), 1)
      backlogMs -= old.pcm.length / 16
      dropped++
      this.emit(old, '', null) // an empty final only closes the utterance's partial
    }
    if (!dropped) return
    this.dropped += dropped
    this.ev.log('asr_backlog_drop', { dropped, total: this.dropped, backlogMs: Math.round(backlogMs), model: this.cfg.model, backend: this.cfg.backend })
    this.ev.notice?.(
      process.platform === 'darwin'
        ? t('Распознавание не успевает за речью, пропущено фраз: {n}. Выберите модель поменьше в «Настройки → Распознавание».', { n: this.dropped })
        : t('Распознавание не успевает за речью, пропущено фраз: {n}. Выберите модель поменьше или движок CUDA в «Настройки → Распознавание».', {
            n: this.dropped
          })
    )
  }

  /** One request with a deadline; on a timeout the server is presumed hung, so I kill and restart it. */
  private async request(sc: WhisperSidecar, pcm: Int16Array, lang: AsrConfig['language'], timeoutMs: number): Promise<WhisperResult> {
    const ctl = new AbortController()
    const timer = setTimeout(() => ctl.abort(), timeoutMs)
    try {
      return await sc.transcribe(pcm, lang, '', ctl.signal)
    } catch (e) {
      if (ctl.signal.aborted) this.hung(sc, timeoutMs)
      throw e
    } finally {
      clearTimeout(timer)
    }
  }

  private hung(sc: WhisperSidecar, timeoutMs: number): void {
    if (this.sidecar !== sc) return
    clearTimeout(this.stableTimer)
    this.ev.log('asr_timeout', { timeoutMs, model: this.cfg.model, backend: this.cfg.backend, restarts: this.restarts })
    sc.stop()
    this.sidecar = null
    this.st = { ...this.st, error: t('Распознавание не ответило за {s} с — перезапуск', { s: Math.round(timeoutMs / 1000) }) }
    this.refreshStatus()
    // Like a crash: a server that hangs again and again stops being restarted on its own; the next job still tries.
    if (this.restarts++ < 3) void this.ensure()
  }

  /** The running server, started if needed and past its warm-up; null when there is none to ask or it was stopped meanwhile. */
  private async server(gen: number): Promise<WhisperSidecar | null> {
    // A second round covers a server that hung in its warm-up and was replaced while I waited.
    for (let round = 0; round < 2 && gen === this.gen; round++) {
      const sc = (await this.ensure()) ? this.sidecar : null
      if (!sc || gen !== this.gen) return null
      if (this.warmup?.sc === sc) await this.warmup.done
      if (sc.running && this.sidecar === sc) return sc
    }
    return null
  }

  /** A phrase whose connection was lost is sent once more; a partial is not, the next one covers it. */
  private async recognize(sc: WhisperSidecar, job: AsrJob, lang: AsrConfig['language'], gen: number): Promise<WhisperResult> {
    const timeoutMs = requestTimeoutMs(job.pcm.length / 16)
    try {
      return await this.request(sc, job.pcm, lang, timeoutMs)
    } catch (e) {
      if (!job.final || gen !== this.gen || !connectionLost(e)) throw e
      this.ev.log('asr_retry', failure(e))
      await new Promise((r) => setTimeout(r, RETRY_DELAY_MS))
      const again = await this.server(gen)
      if (!again) throw e
      return await this.request(again, job.pcm, lang, timeoutMs)
    }
  }

  /** Closes the utterance without a text; the user hears of it, unless it was stopped or `shown` already says why. */
  private lose(job: AsrJob, gen: number, shown: string | null = null): void {
    if (!job.final) return
    this.emit(job, '', null)
    if (gen !== this.gen || this.disposed) return
    this.lost++
    this.ev.log('asr_lost', { total: this.lost, audioMs: Math.round(job.pcm.length / 16) })
    if (!shown) this.ev.notice?.(t('Сбой распознавания, потеряно фраз: {n}. Вопрос можно ввести вручную.', { n: this.lost }))
  }

  private async recognizeCloud(job: AsrJob, lang: AsrConfig['language'], apiKey: string | null, gen: number): Promise<WhisperResult> {
    const attempt = async () => {
      const ctl = new AbortController()
      let timedOut = false
      const timer = setTimeout(() => {
        timedOut = true
        ctl.abort()
      }, CLOUD_TIMEOUT_MS)
      this.cloudAbort = ctl
      try {
        return await transcribeCloud(
          this.fetch,
          job.pcm,
          lang,
          { baseUrl: this.cfg.cloudUrl!, model: this.cfg.cloudModel!, apiKey },
          ctl.signal
        )
      } catch (e) {
        if (timedOut && gen === this.gen) {
          throw new ProviderError(appError('timeout', t('нет ответа за {timeoutMs} мс', { timeoutMs: CLOUD_TIMEOUT_MS })))
        }
        throw e
      } finally {
        clearTimeout(timer)
        if (this.cloudAbort === ctl) this.cloudAbort = null
      }
    }
    try {
      return await attempt()
    } catch (e) {
      if (gen !== this.gen || !isRetryable(toAppError(e))) throw e
      this.ev.log('asr_retry', failure(e))
      await new Promise((r) => setTimeout(r, RETRY_DELAY_MS))
      if (gen !== this.gen) throw e
      return await attempt()
    }
  }

  private async pump(): Promise<void> {
    if (this.busy) return
    this.busy = true
    try {
      while (this.queue.length) {
        const job = this.queue.shift()!
        this.current = job
        const gen = this.gen
        if (this.isCloud && !job.final) continue
        if (!(await this.ensure()) || gen !== this.gen) {
          this.lose(job, gen, this.st.error)
          continue
        }
        if (this.silero) {
          const speechS = await this.silero.speechSeconds(job.pcm)
          if (gen === this.gen && speechS >= 0 && speechS < MIN_SPEECH_S) {
            if (job.final) {
              this.ev.log('asr_nonspeech', { audioMs: Math.round(job.pcm.length / 16), speechMs: Math.round(speechS * 1000) })
              this.emit(job, '', null)
            }
            continue
          }
        }
        const lang = this.cfg.language
        if (this.isCloud) {
          if (!job.final) continue
          const gate = this.checkCloud()
          if (!gate.ok) {
            this.refreshStatus()
            this.lose(job, gen, gate.error)
            continue
          }
          try {
            const r = await this.recognizeCloud(job, lang, gate.apiKey, gen)
            if (gen !== this.gen) {
              if (job.final) this.emit(job, '', null)
              continue
            }
            this.cloudError = null
            this.st = { ...this.st, lastLatencyMs: r.ms, error: null }
            this.refreshStatus()
            this.ev.log('asr_latency', { ms: r.ms, audioMs: Math.round(job.pcm.length / 16), lang, model: this.cfg.cloudModel, backend: 'cloud' })
            const garbage = isHallucination(r.text) || (r.noSpeech > 0.6 && r.avgLogprob < -1)
            let text = garbage ? '' : stripTags(r.text)
            if (text) text = applyVocabulary(text, this.cfg.vocabulary)
            const detected = normalizeAsrLang(r.lang)
            this.emit(job, text, detected && LANGS.has(detected) ? detected : null)
          } catch (e) {
            if (gen === this.gen) {
              const err = toAppError(e)
              this.ev.log('asr_error', failure(e))
              this.cloudError = err.message
              this.refreshStatus()
              this.lose(job, gen, this.st.error)
            } else {
              this.lose(job, gen)
            }
          }
          continue
        }
        const sc = await this.server(gen)
        if (!sc) {
          this.lose(job, gen, this.st.error)
          continue
        }
        try {
          const r = await this.recognize(sc, job, lang, gen)
          if (gen !== this.gen) {
            if (job.final) this.emit(job, '', null)
            continue
          }
          this.st = { ...this.st, lastLatencyMs: r.ms }
          if (job.final) {
            this.ev.status(this.st)
            this.ev.log('asr_latency', { ms: r.ms, audioMs: Math.round(job.pcm.length / 16), lang, model: this.cfg.model, backend: this.cfg.backend })
          }
          const garbage = isHallucination(r.text) || (r.noSpeech > 0.6 && r.avgLogprob < -1)
          let text = garbage ? '' : stripTags(r.text)
          if (text) text = applyVocabulary(text, this.cfg.vocabulary)
          const detected = normalizeAsrLang(r.lang)
          this.emit(job, text, detected && LANGS.has(detected) ? detected : null)
        } catch (e) {
          if (gen === this.gen) this.ev.log('asr_error', failure(e))
          this.lose(job, gen)
        }
      }
    } finally {
      if (this.current) this.release([this.current])
      this.current = null
      this.busy = false
      if (this.sidecar && !this.isCloud) this.touch()
    }
  }

  private emit(job: AsrJob, text: string, lang: string | null): void {
    this.ev.segment({
      sessionId: job.sessionId,
      segmentId: job.utteranceId,
      source: job.source,
      startMs: job.startMs,
      endMs: job.endMs,
      text: text && job.clipped && !job.final ? `…${text}` : text,
      isFinal: job.final,
      lang
    })
    if (job.final) this.release([job])
  }
}
