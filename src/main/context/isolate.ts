import type { ExtractFailure, ExtractJob, ExtractResult } from './extract'

/** The part of Electron's UtilityProcess I use. */
export interface ImportChild {
  readonly pid?: number
  postMessage(message: unknown): void
  kill(): boolean
  once(event: string, cb: (arg: unknown) => void): unknown
}

export interface IsolateOptions {
  start(): ImportChild
  /** Memory the process takes now, MB; null when it is not known. */
  memoryMb(pid: number): number | null
  timeoutMs: number
  limitMb: number
  pollMs?: number
  forceKill(pid: number): void
  /** How long a killed process may take to leave before forceKill. */
  graceMs?: number
}

// Keyed by every reason there is, so that a new one cannot be forgotten here.
const REASONS: Record<ExtractFailure, true> = {
  password: true,
  damaged: true,
  oldDoc: true,
  tooLong: true,
  tooBig: true,
  timeout: true,
  crashed: true
}

/** A document that has taken over the process answers whatever it likes, so I take only what the job could give. */
function trusted(message: unknown, job: ExtractJob): ExtractResult {
  const crashed: ExtractResult = { ok: false, reason: 'crashed' }
  if (typeof message !== 'object' || message === null) return crashed
  const { ok, pages, reason } = message as Record<string, unknown>
  if (ok === false) return typeof reason === 'string' && Object.hasOwn(REASONS, reason) ? { ok, reason: reason as ExtractFailure } : crashed
  if (ok !== true || !Array.isArray(pages) || pages.length > job.maxChars || (job.kind === 'docx' && pages.length !== 1)) return crashed
  let chars = 0
  // Not every(): it skips the holes of a sparse array.
  for (const page of pages) {
    if (typeof page !== 'string') return crashed
    chars += page.length
    if (chars > job.maxChars) return crashed
  }
  return { ok, pages }
}

const live = new Set<ImportChild>()

/** The app calls it on quit; a process busy parsing would not notice by itself. */
export function stopImports(): void {
  for (const child of live) child.kill()
}

/** Parses one document in a process of its own, so a hostile or broken file can only take that process down. */
export function extractIsolated(job: ExtractJob, o: IsolateOptions): Promise<ExtractResult> {
  return new Promise((resolve) => {
    let child: ImportChild
    try {
      child = o.start()
    } catch {
      resolve({ ok: false, reason: 'crashed' })
      return
    }
    live.add(child)
    let done = false
    const finish = (result: ExtractResult) => {
      if (done) return
      done = true
      clearTimeout(timer)
      clearInterval(poll)
      resolve(result)
      if (!live.has(child)) return
      child.kill()
      // On macOS kill() is a SIGTERM, which a process stuck in a loop may sit out.
      setTimeout(() => {
        if (live.has(child) && child.pid !== undefined) o.forceKill(child.pid)
      }, o.graceMs ?? 2000).unref()
    }
    const timer = setTimeout(() => finish({ ok: false, reason: 'timeout' }), o.timeoutMs)
    const poll = setInterval(() => {
      const mb = child.pid === undefined ? null : o.memoryMb(child.pid)
      if (mb !== null && mb > o.limitMb) finish({ ok: false, reason: 'tooBig' })
    }, o.pollMs ?? 200)
    child.once('spawn', () => {
      if (done) child.kill()
      else child.postMessage(job)
    })
    child.once('message', (m) => finish(trusted(m, job)))
    child.once('error', () => finish({ ok: false, reason: 'crashed' }))
    child.once('exit', () => {
      live.delete(child)
      finish({ ok: false, reason: 'crashed' })
    })
  })
}
