import { t } from '@shared/i18n'
import { LOOPBACK_REASON } from '@shared/loopback'
import { execFile, spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { promisify } from 'node:util'
import type { LoopbackFailure, PlaybackDevice, SystemAudioMessage, SystemAudioStart } from '@shared/types'

const exec = promisify(execFile)
const FRAME_BYTES = 320 * 4
// DEVICE_EXIT in resources/loopback.cs.
const DEVICE_EXIT = 3

// WHATWG labels for the OEM code pages a Windows console may use; the rest are close enough to windows-1252.
const OEM_LABELS: Record<number, string> = { 866: 'ibm866', 1251: 'windows-1251', 936: 'gbk', 65001: 'utf-8' }
let oemPage: Promise<number> | undefined

function oemCodePage(): Promise<number> {
  oemPage ??= exec('reg', ['query', 'HKLM\\SYSTEM\\CurrentControlSet\\Control\\Nls\\CodePage', '/v', 'OEMCP'], { windowsHide: true, timeout: 3000 })
    .then(({ stdout }) => Number(/OEMCP\s+REG_SZ\s+(\d+)/.exec(stdout)?.[1]) || 0)
    .catch(() => 0)
  return oemPage
}

/** The helper writes UTF-8, but the .NET runtime and cmd print in the console's OEM code page when the helper fails to start. */
export function decodeConsole(buf: Uint8Array, oemCp = 0): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf)
  } catch {
    return new TextDecoder(OEM_LABELS[oemCp] ?? 'windows-1252').decode(buf)
  }
}

/** Replaces absolute paths with the file name: the user's Windows account name is in them. */
export function scrubPaths(text: string): string {
  return text.replace(/[A-Za-z]:\\[^\r\n"'<>|*?]*[\\/]([^\\/\r\n"'<>|*?\s]+)/g, '$1')
}

export class LoopbackError extends Error {
  constructor(readonly failed: LoopbackFailure) {
    super(t(LOOPBACK_REASON[failed]))
  }
}

export class NativeLoopback {
  private streams = new Map<string, ChildProcessWithoutNullStreams>()
  private version = 0

  constructor(
    private helper: string,
    private log: (kind: string, data: unknown) => void = () => {},
    private readyMs = 5000
  ) {}

  /** The user gets a short reason; the raw output goes to the log with paths scrubbed. */
  private async helperError(e: unknown): Promise<LoopbackError> {
    const err = e as { code?: string | number | null; killed?: boolean; stderr?: unknown }
    const raw = err.stderr instanceof Uint8Array ? err.stderr : undefined
    const detail = raw?.length
      ? scrubPaths(decodeConsole(raw, await oemCodePage()))
          .trim()
          .slice(0, 500)
      : undefined
    const failed = err.code === DEVICE_EXIT ? 'device' : err.code === 'ENOENT' ? 'helper_missing' : err.killed ? 'helper_timeout' : 'helper_failed'
    this.log('loopback_helper_failed', { failed, code: err.code ?? null, detail })
    return new LoopbackError(failed)
  }

  async devices(): Promise<PlaybackDevice[]> {
    if (process.platform !== 'win32') return []
    try {
      const { stdout } = await exec(this.helper, ['--list'], { windowsHide: true, timeout: 5000, maxBuffer: 65536, encoding: 'buffer' })
      const devices: unknown = JSON.parse(decodeConsole(stdout))
      if (!Array.isArray(devices)) throw new Error('not a list')
      return devices as PlaybackDevice[]
    } catch (e) {
      throw await this.helperError(e)
    }
  }

  /** start() for the renderer: the failures it has to act on come back as a value. */
  async tryStart(token: string, deviceId: string, send: (message: SystemAudioMessage) => void): Promise<SystemAudioStart> {
    try {
      return await this.start(token, deviceId, send)
    } catch (e) {
      if (e instanceof LoopbackError) return { failed: e.failed }
      throw e
    }
  }

  async start(token: string, deviceId: string, send: (message: SystemAudioMessage) => void): Promise<{ label: string }> {
    const version = this.version
    if (typeof token !== 'string' || !/^[\w-]{1,64}$/.test(token) || this.streams.has(token)) throw new Error(t('Недопустимый ID захвата'))
    if (typeof deviceId !== 'string' || deviceId.length > 512) throw new Error(t('Недопустимое устройство вывода'))
    const device = (await this.devices()).find((d) => d.id === deviceId)
    if (version !== this.version) throw new Error(t('Захват отменён'))
    if (!device) throw new LoopbackError('device')
    if (this.streams.has(token)) throw new Error(t('Захват уже запущен'))
    let child: ChildProcessWithoutNullStreams
    try {
      child = spawn(this.helper, ['--capture', deviceId], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] })
    } catch (e) {
      throw await this.helperError(e) // For codes like UNKNOWN (an antivirus block) Node throws instead of emitting «error».
    }
    this.streams.set(token, child)
    child.stdin.on('error', () => {}) // A device can disappear while stop is closing its pipe; close reports the failure.
    let ready = false
    let failing = false
    let stderr: Buffer = Buffer.alloc(0)
    let pending = Buffer.alloc(0)
    const flush = () => {
      while (ready && pending.length >= FRAME_BYTES) {
        const pcm = new Uint8Array(FRAME_BYTES)
        pcm.set(pending.subarray(0, FRAME_BYTES))
        pending = pending.subarray(FRAME_BYTES)
        send({ token, pcm: pcm.buffer })
      }
    }
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => {
        failing = true
        if (this.streams.get(token) === child) this.streams.delete(token)
        child.kill()
        void this.helperError({ killed: true, stderr }).then(reject)
      }, this.readyMs)
      child.stdout.on('data', (data: Buffer) => {
        pending = Buffer.concat([pending, data])
        flush()
      })
      child.stderr.on('data', (data: Buffer) => {
        stderr = Buffer.concat([stderr, data]).subarray(-4096)
        if (!ready && stderr.includes('READY\r\n')) {
          ready = true
          clearTimeout(timeout)
          resolve()
          flush()
        }
      })
      child.on('error', (e) => {
        clearTimeout(timeout)
        failing = true
        if (this.streams.get(token) === child) this.streams.delete(token)
        void this.helperError(e).then(reject)
      })
      child.on('close', (code) => {
        clearTimeout(timeout)
        const active = this.streams.get(token) === child
        if (active) this.streams.delete(token)
        if (failing) return
        if (!active) return reject(new Error(t('Захват отменён')))
        void this.helperError({ code, stderr }).then((e) => {
          if (!ready) reject(e)
          else send({ token, failed: e.failed })
        })
      })
    })
    return { label: device.label }
  }

  async stop(token: string): Promise<void> {
    const child = this.streams.get(token)
    if (!child) return
    this.streams.delete(token)
    await new Promise<void>((resolve) => {
      const timeout = setTimeout(() => child.kill(), 1000)
      child.once('close', () => {
        clearTimeout(timeout)
        resolve()
      })
      child.stdin.end('stop\n')
    })
  }

  stopAll(): void {
    this.version++
    for (const child of this.streams.values()) child.kill()
    this.streams.clear()
  }
}
