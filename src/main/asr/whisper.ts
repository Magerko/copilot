import { t } from '@shared/i18n'
import { spawn, type ChildProcess } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { createServer } from 'node:net'
import { dirname } from 'node:path'
import type { Lang } from '@shared/types'
import type { FetchFn } from '../providers/adapter'

export interface WhisperResult {
  text: string
  lang: string | null
  langProb: number | null
  noSpeech: number
  avgLogprob: number
  ms: number
}

// Whisper's well-known hallucinations on silence/noise, seen in RU/UA/EN subtitles it was trained on.
const HALLUCINATIONS = [
  /^(продолжение следует|субтитры (сделал|создавал|делал)|редактор субтитров|спасибо за просмотр|подписывайтесь)/i,
  /^(thank you( so much)? for watching|thanks for watching|please subscribe|subtitles by)/i,
  /^(дякую за перегляд|субтитри)/i,
  /^(titulky( vytvořil| připravil)?|české titulky|překlad a titulky|děkuj(i|eme) za (pozornost|zhlédnutí|sledování)|odebírejte|www\.titulky\.com)/iu,
  /^[.\s…♪]*$/
]

const ASR_LANG_MAP: Record<string, Lang> = {
  ru: 'ru',
  russian: 'ru',
  uk: 'uk',
  ukrainian: 'uk',
  en: 'en',
  english: 'en',
  cs: 'cs',
  czech: 'cs'
}

export function normalizeAsrLang(raw: string | null | undefined): Lang | null {
  if (!raw) return null
  return ASR_LANG_MAP[raw.trim().toLowerCase()] ?? null
}

// On music/noise whisper emits non-speech annotations in brackets/parens/asterisks or musical notes,
// e.g. "[музыка]", "[тревожная музыка]", "(applause)", "[BLANK_AUDIO]", "♪♪". Real speech almost never
// carries them, so I strip them out.
const TAG = /[[({（【][^\])}）】]*[\])}）】]|\*[^*]+\*|[♪♫🎶🎵]+/gu

export function stripTags(text: string): string {
  return text.replace(TAG, ' ').replace(/\s+/g, ' ').trim()
}

export function isHallucination(text: string): boolean {
  const t = text.trim().replace(/^[\s.,!-]+/, '')
  if (!t) return true
  // Nothing but bracketed non-speech tags ("[музыка]") is not speech.
  if (!stripTags(t)) return true
  return HALLUCINATIONS.some((r) => r.test(t))
}

function norm(w: string): string {
  return w.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '')
}

function lev(a: string, b: string): number {
  const n = b.length
  if (!a.length) return n
  if (!n) return a.length
  const d = Array.from({ length: n + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0]
    d[0] = i
    for (let j = 1; j <= n; j++) {
      const tmp = d[j]
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1))
      prev = tmp
    }
  }
  return d[n]
}

// The vocabulary used to go into whisper's prompt, but whisper.cpp regurgitates the prompt on noise —
// that is where phantom "Docker"/"Kubernetes" came from. Instead I fix the spelling/casing of a known
// term the model ALREADY produced; a fuzzy match can only rewrite a word that was recognized, never
// insert one that was not spoken. Short terms match on casing only, to avoid "reacts" → "React".
export function applyVocabulary(text: string, vocab: string[]): string {
  const terms = vocab.map((t) => ({ canon: t, key: norm(t) })).filter((t) => t.key.length >= 3)
  if (!terms.length) return text
  return text.replace(/\p{L}[\p{L}\p{N}]*/gu, (word) => {
    const k = norm(word)
    if (k.length < 3) return word
    for (const t of terms) {
      if (k === t.key) return t.canon
      if (t.key.length >= 6 && Math.abs(k.length - t.key.length) <= 2) {
        const d = lev(k, t.key)
        if (d > 0 && d <= Math.floor(t.key.length * 0.2)) return t.canon
      }
    }
    return word
  })
}

export function encodeWav(pcm: Int16Array, sampleRate = 16000): Buffer {
  const data = Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength)
  const h = Buffer.alloc(44)
  h.write('RIFF', 0)
  h.writeUInt32LE(36 + data.length, 4)
  h.write('WAVE', 8)
  h.write('fmt ', 12)
  h.writeUInt32LE(16, 16)
  h.writeUInt16LE(1, 20)
  h.writeUInt16LE(1, 22)
  h.writeUInt32LE(sampleRate, 24)
  h.writeUInt32LE(sampleRate * 2, 28)
  h.writeUInt16LE(2, 32)
  h.writeUInt16LE(16, 34)
  h.write('data', 36)
  h.writeUInt32LE(data.length, 40)
  return Buffer.concat([h, data])
}

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const s = createServer()
    s.unref()
    s.on('error', reject)
    s.listen(0, '127.0.0.1', () => {
      const port = (s.address() as { port: number }).port
      s.close(() => resolve(port))
    })
  })
}

// whisper-server drops a connection idle for 5 s. With the main thread busy at that moment (Silero loads on the first phrase) fetch does not
// notice, sends the phrase into the dead one and fails, so I never leave one open.
const HEADERS = { connection: 'close' }

const LOST = new Set(['ECONNREFUSED', 'ECONNRESET', 'ECONNABORTED', 'EPIPE', 'UND_ERR_SOCKET'])

interface FetchCause {
  code?: string
  syscall?: string
}

/** What fetch hides behind «fetch failed». */
export function failure(e: unknown): { message: string; code?: string } {
  const code = ((e as Error | null)?.cause as FetchCause | undefined)?.code
  return { message: e instanceof Error ? e.message : String(e), ...(code && { code }) }
}

/** The connection was refused or broke off; not a server that takes too long. */
export function connectionLost(e: unknown): boolean {
  const cause = (e as Error | null)?.cause as FetchCause | undefined
  return !!cause?.code && (LOST.has(cause.code) || cause.syscall === 'connect')
}

export interface SidecarOptions {
  serverPath: string
  modelPath: string
  threads: number
  onExit?: (code: number | null) => void
  onLog?: (line: string) => void
}

// Maps a whisper-server startup crash to an actionable hint. Windows reports exception codes as a signed
// int32, so I normalize to unsigned before matching the well-known NTSTATUS values.
export function diagnoseWhisperFailure(exitCode: number | null, lines: string[], platform: NodeJS.Platform = process.platform): string | null {
  const text = lines.join('\n').toLowerCase()
  const mac = platform === 'darwin'
  // Homebrew upgrades ggml separately, and an engine linked against the old version stops loading.
  if (mac && /library not loaded|symbol not found/.test(text))
    return t('не загрузилась библиотека whisper.cpp — переустановите движок в Терминале: brew reinstall whisper-cpp')
  const u = (exitCode ?? 0) >>> 0
  if (/msvcp140|vcruntime140|vcomp140|the code execution cannot proceed|не удалось запустить/.test(text) || u === 0xc0000135)
    return t('не хватает Microsoft Visual C++ Redistributable (x64) — установите его с сайта Microsoft и перезапустите')
  if (/illegal instruction|invalid opcode|unsupported instruction/.test(text) || u === 0xc000001d)
    return t('процессор, похоже, без нужных инструкций (AVX) — на старом CPU whisper.cpp может не запускаться')
  if (/cuda|cublas|nvcuda|cudart|no cuda-capable|cublaslt/.test(text))
    return t('ошибка CUDA/видеокарты — обновите драйвер NVIDIA или выберите CPU-движок в «Настройки → Распознавание»')
  // The Metal backend logs every step as ggml_metal_*, so on a Mac that prefix says nothing about the model.
  if (/failed to load model|invalid model|unknown (model )?architecture|bad magic|wrong magic|corrupt/.test(text) || (!mac && /ggml_/.test(text)))
    return t('файл модели повреждён или несовместим — удалите и скачайте модель заново')
  if (/address already in use|eaddrinuse|bind.*fail/.test(text)) return t('порт занят другим процессом — закройте лишние копии и попробуйте снова')
  if (u === 0xc0000005) return t('аварийное завершение (access violation) — возможно, повреждён движок или модель; переустановите распознавание')
  if (/access is denied|отказано в доступе|0x80070005/.test(text) || u === 0xc0000022)
    return t('запуск заблокирован (антивирус или права доступа) — добавьте папку приложения в исключения')
  return null
}

function spawnFailure(e: unknown): Error {
  const code = (e as NodeJS.ErrnoException)?.code ?? String(e)
  const hint =
    code === 'ENOENT'
      ? t('файл движка не найден — установите распознавание заново')
      : code === 'EPERM' || code === 'EACCES' || code === 'EBUSY'
        ? t('запуск заблокирован (антивирус или права доступа) — добавьте папку приложения в исключения')
        : t('файл движка повреждён или заблокирован антивирусом — установите распознавание заново')
  return new Error(t('Не удалось запустить whisper-server ({code}): {hint}', { code, hint }))
}

export class WhisperSidecar {
  private proc: ChildProcess | null = null
  // http://127.0.0.1:<port>/<secret>; every route of the server lives under the secret prefix.
  private base = ''
  // Grows with every start() and stop(), so a start that has been stopped, even if another followed, knows it.
  private run = 0
  private exitCode: number | null = null
  // Last stdout/stderr lines, kept so a startup crash can be explained instead of just "завершился при запуске".
  private tail: string[] = []

  constructor(
    private opts: SidecarOptions,
    private fetch: FetchFn
  ) {}

  get running(): boolean {
    return !!this.proc && this.proc.exitCode === null
  }

  get recentOutput(): string[] {
    return this.tail
  }

  async start(): Promise<void> {
    const run = ++this.run
    const port = await freePort()
    if (run !== this.run) throw new Error('stopped')
    // whisper-server has no auth and answers any Origin with ACAO *, so a web page or another local process could
    // transcribe through it or crash it with /load. I put every route under a 128-bit prefix only this process knows.
    const prefix = `/${randomBytes(16).toString('hex')}`
    this.base = `http://127.0.0.1:${port}${prefix}`
    this.exitCode = null
    this.tail = []
    const args = ['-m', this.opts.modelPath, '--host', '127.0.0.1', '--port', String(port), '--request-path', prefix, '-t', String(this.opts.threads)]
    let failed: unknown = null
    let proc: ChildProcess
    try {
      proc = spawn(this.opts.serverPath, args, { cwd: dirname(this.opts.serverPath), windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
    } catch (e) {
      throw spawnFailure(e)
    }
    this.proc = proc
    proc.on('error', (e) => {
      // A process that did start reports a failed kill here as well, and that one is still running.
      if (proc.pid !== undefined) return
      failed = e
      if (this.proc === proc) this.proc = null
    })
    const onData = (b: Buffer) => {
      for (const line of b.toString('utf8').split('\n')) {
        const t = line.trim()
        if (!t) continue
        this.opts.onLog?.(t.slice(0, 300))
        this.tail.push(t.slice(0, 200))
      }
      if (this.tail.length > 24) this.tail.splice(0, this.tail.length - 24)
    }
    proc.stdout?.on('data', onData)
    proc.stderr?.on('data', onData)
    proc.on('exit', (code) => {
      if (this.proc === proc) this.proc = null
      if (run !== this.run) return
      this.exitCode = code
      this.opts.onExit?.(code)
    })
    const deadline = Date.now() + 60_000
    while (Date.now() < deadline) {
      if (failed) throw spawnFailure(failed)
      if (run !== this.run) throw new Error('stopped')
      if (!this.running) throw new Error(this.startupError(t('whisper-server завершился при запуске')))
      try {
        // The server binds only after the model has loaded. /health under the prefix also proves that the answer comes
        // from my server and not from whoever else grabbed the port.
        const r = await this.fetch(`${this.base}/health`, { headers: HEADERS, signal: AbortSignal.timeout(1000) })
        if (r.ok) return
      } catch {
        // server not up yet — keep polling
      }
      await new Promise((r) => setTimeout(r, 200))
    }
    throw new Error(this.startupError(t('whisper-server не ответил за 60 с')))
  }

  private startupError(base: string): string {
    const hint = diagnoseWhisperFailure(this.exitCode, this.tail)
    const code = this.exitCode != null ? t(' (код {exitCode})', { exitCode: this.exitCode }) : ''
    const out = this.tail.length ? t(' — вывод: {v}', { v: this.tail.slice(-4).join(' | ') }) : ''
    return `${base}${code}${hint ? `. ${hint}` : ''}${out}`
  }

  stop(): void {
    this.run++
    this.proc?.kill()
    this.proc = null
  }

  async transcribe(pcm: Int16Array, language: 'auto' | Lang, prompt: string, signal?: AbortSignal): Promise<WhisperResult> {
    const t0 = Date.now()
    const form = new FormData()
    form.append('file', new Blob([new Uint8Array(encodeWav(pcm))], { type: 'audio/wav' }), 'audio.wav')
    form.append('response_format', 'verbose_json')
    form.append('language', language)
    form.append('temperature', '0')
    if (prompt) form.append('prompt', prompt)
    const res = await this.fetch(`${this.base}/inference`, { method: 'POST', headers: HEADERS, body: form, signal })
    if (!res.ok) throw new Error(`whisper HTTP ${res.status}`)
    const j = (await res.json()) as {
      text?: string
      detected_language?: string
      language?: string
      detected_language_probability?: number
      segments?: { text?: string; avg_logprob?: number; no_speech_prob?: number }[]
    }
    const segs = j.segments ?? []
    const noSpeech = segs.length ? Math.min(...segs.map((s) => s.no_speech_prob ?? 0)) : 0
    const avgLogprob = segs.length ? segs.reduce((n, s) => n + (s.avg_logprob ?? 0), 0) / segs.length : 0
    return {
      text: (j.text ?? '').replace(/\s+/g, ' ').trim(),
      lang: normalizeAsrLang(j.detected_language ?? j.language) ?? (language !== 'auto' ? language : null),
      langProb: j.detected_language_probability ?? null,
      noSpeech,
      avgLogprob,
      ms: Date.now() - t0
    }
  }
}
