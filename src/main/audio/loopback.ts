import { t } from '@shared/i18n'
import { execFile, spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { basename } from 'node:path'
import { promisify } from 'node:util'
import type { PlaybackDevice, SystemAudioMessage } from '@shared/types'

const exec = promisify(execFile)
const FRAME_BYTES = 320 * 4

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

export class NativeLoopback {
  private streams = new Map<string, ChildProcessWithoutNullStreams>()
  private version = 0

  constructor(
    private helper: string,
    private log: (kind: string, data: unknown) => void = () => {}
  ) {}

  /** The user gets the file name and a short reason; the raw output goes to the log with paths scrubbed. */
  private async helperError(e: unknown): Promise<Error> {
    const err = e as { code?: string | number; stderr?: unknown }
    const raw = err.stderr instanceof Uint8Array ? err.stderr : undefined
    const detail = raw?.length ? scrubPaths(decodeConsole(raw, await oemCodePage())).trim().slice(0, 500) : undefined
    this.log('loopback_helper_failed', { code: err.code ?? null, detail })
    const file = basename(this.helper)
    const option = t('Автоматически — системный звук')
    return new Error(
      err.code === 'ENOENT'
        ? t('Помощник {file} не найден. Выберите «{option}» (весь звук Windows) в настройках устройств.', { file, option })
        : t('Помощник {file} завершился с ошибкой. Выберите «{option}» (весь звук Windows) в настройках устройств.', { file, option })
    )
  }

  async devices(): Promise<PlaybackDevice[]> {
    if (process.platform !== 'win32') return []
    try {
      const { stdout } = await exec(this.helper, ['--list'], { windowsHide: true, timeout: 5000, maxBuffer: 65536, encoding: 'buffer' })
      return JSON.parse(decodeConsole(stdout)) as PlaybackDevice[]
    } catch (e) {
      throw await this.helperError(e)
    }
  }

  async start(token: string, deviceId: string, send: (message: SystemAudioMessage) => void): Promise<{ label: string }> {
    const version = this.version
    if (typeof token !== 'string' || !/^[\w-]{1,64}$/.test(token) || this.streams.has(token)) throw new Error(t('Недопустимый ID захвата'))
    if (typeof deviceId !== 'string' || deviceId.length > 512) throw new Error(t('Недопустимое устройство вывода'))
    const device = (await this.devices()).find((d) => d.id === deviceId)
    if (version !== this.version) throw new Error(t('Захват отменён'))
    if (!device) throw new Error(t('Выбранное устройство воспроизведения недоступно'))
    if (this.streams.has(token)) throw new Error(t('Захват уже запущен'))
    const child = spawn(this.helper, ['--capture', deviceId], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] })
    this.streams.set(token, child)
    child.stdin.on('error', () => {}) // A device can disappear while stop is closing its pipe; close reports the failure.
    let ready = false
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
        child.kill()
        reject(new Error(t('Устройство вывода не отвечает')))
      }, 5000)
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
        this.streams.delete(token)
        void this.helperError(e).then(reject)
      })
      child.on('close', (code) => {
        clearTimeout(timeout)
        const active = this.streams.get(token) === child
        if (active) this.streams.delete(token)
        void oemCodePage().then((cp) => {
          const error = scrubPaths(decodeConsole(stderr, cp)).replace('READY', '').trim() || t('Захват устройства вывода завершился ({code})', { code })
          if (!ready) reject(new Error(error))
          else if (active) send({ token, error })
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
