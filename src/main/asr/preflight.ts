import { t, tk } from '@shared/i18n'
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { createServer } from 'node:net'
import { release } from 'node:os'
import { dirname, join } from 'node:path'
import { diagnoseWhisperFailure } from './whisper'

/** The VC++ 2015–2022 x64 runtime files the Windows whisper.cpp builds link against (vcomp140 is its OpenMP). */
export const VC_DLLS = ['vcruntime140.dll', 'vcruntime140_1.dll', 'msvcp140.dll', 'vcomp140.dll']

export type CheckState = 'ok' | 'fail' | 'unknown'

export interface PreflightIssue {
  id: 'vcredist' | 'avx' | 'port' | 'server'
  /** fatal stops the install before the large model download; the user can still override it. */
  fatal: boolean
  message: string
}

export interface EnvFacts {
  windowsBuild: number | null
  avx: CheckState
  avx2: CheckState
  vcRuntime: CheckState
  missingDlls: string[]
  loopbackPort: CheckState
}

export interface PreflightDeps {
  platform: NodeJS.Platform
  osRelease: string
  system32: string
  exists(path: string): boolean
  /** [avx, avx2] from the OS, or null when it cannot tell. */
  cpuFeatures(): Promise<[boolean, boolean] | null>
  canBindLoopback(): Promise<boolean>
  /** Runs `whisper-server --help`: exit code and output, without a model. */
  runServerHelp(serverPath: string): Promise<{ code: number | null; output: string[] }>
}

const MSG = {
  vcredist: tk(
    'Не найден Microsoft Visual C++ Redistributable 2015–2022 (x64): без него whisper-server не запустится. Установите его с сайта Microsoft (vc_redist.x64.exe) и повторите.'
  ),
  avx: tk(
    'Процессор не поддерживает AVX: сборки whisper.cpp для Windows на нём, скорее всего, не запустятся. Распознавание речи на этом компьютере недоступно — вопросы можно вводить текстом.'
  ),
  port: tk(
    'Не удалось открыть локальный порт на 127.0.0.1: распознавание работает как локальный сервер. Проверьте, не блокирует ли антивирус или файрвол локальные подключения.'
  ),
  server: tk('Пробный запуск whisper-server не удался')
}

export async function checkEnvironment(d: PreflightDeps): Promise<{ facts: EnvFacts; issues: PreflightIssue[] }> {
  const facts: EnvFacts = { windowsBuild: null, avx: 'unknown', avx2: 'unknown', vcRuntime: 'unknown', missingDlls: [], loopbackPort: 'unknown' }
  const issues: PreflightIssue[] = []
  if (d.platform === 'win32') {
    facts.windowsBuild = Number(d.osRelease.split('.')[2]) || null
    facts.missingDlls = VC_DLLS.filter((f) => !d.exists(join(d.system32, f)))
    facts.vcRuntime = facts.missingDlls.length ? 'fail' : 'ok'
    // Until the release archive is unpacked I cannot tell whether it ships these files itself, so this is not fatal yet.
    if (facts.missingDlls.length) issues.push({ id: 'vcredist', fatal: false, message: t(MSG.vcredist) })
    // The AVX feature flags exist only since Windows 10 2004 (build 19041); older builds answer "no" for every CPU.
    if ((facts.windowsBuild ?? 0) >= 19041) {
      const f = await d.cpuFeatures().catch(() => null)
      if (f) {
        facts.avx = f[0] ? 'ok' : 'fail'
        facts.avx2 = f[1] ? 'ok' : 'fail'
        if (!f[0]) issues.push({ id: 'avx', fatal: true, message: t(MSG.avx) })
      }
    }
  }
  const bind = await d.canBindLoopback().catch(() => false)
  facts.loopbackPort = bind ? 'ok' : 'fail'
  if (!bind) issues.push({ id: 'port', fatal: true, message: t(MSG.port) })
  return { facts, issues }
}

/** After the small engine archive is unpacked and before the large model: does the server binary start at all? */
export async function checkServer(d: PreflightDeps, serverPath: string): Promise<PreflightIssue[]> {
  const issues: PreflightIssue[] = []
  const missing = d.platform === 'win32' ? VC_DLLS.filter((f) => !d.exists(join(d.system32, f)) && !d.exists(join(dirname(serverPath), f))) : []
  let run: { code: number | null; output: string[] }
  try {
    run = await d.runServerHelp(serverPath)
  } catch (e) {
    run = { code: null, output: [e instanceof Error ? e.message : String(e)] }
  }
  const hint = run.code === 0 ? null : diagnoseWhisperFailure(run.code, run.output)
  if (missing.length && (run.code !== 0 || hint === diagnoseWhisperFailure(0xc0000135, [])))
    issues.push({ id: 'vcredist', fatal: true, message: t(MSG.vcredist) })
  else if (run.code !== 0 && hint) issues.push({ id: 'server', fatal: true, message: `${t(MSG.server)}: ${hint}` })
  return issues
}

export class PreflightError extends Error {
  constructor(readonly issues: PreflightIssue[]) {
    super(issues.map((i) => i.message).join('\n'))
    this.name = 'PreflightError'
  }
}

// --- real system probes -------------------------------------------------------------------------------------------

const POWERSHELL = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')

// IsProcessorFeaturePresent through PowerShell's Add-Type: no native addon to ship, and a locked-down PowerShell just means "unknown".
const CPU_SCRIPT =
  "$ProgressPreference = 'SilentlyContinue'; " +
  '$t = Add-Type -MemberDefinition \'[DllImport("kernel32.dll")] public static extern bool IsProcessorFeaturePresent(uint f);\' -Name Cpu -Namespace CopilotProbe -PassThru; ' +
  '[int]$t::IsProcessorFeaturePresent(39); [int]$t::IsProcessorFeaturePresent(40)'

function cpuFeatures(): Promise<[boolean, boolean] | null> {
  return new Promise((resolve) => {
    execFile(
      POWERSHELL,
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(CPU_SCRIPT, 'utf16le').toString('base64')],
      { windowsHide: true, timeout: 15_000 },
      (err, stdout) => {
        const v = String(stdout ?? '')
          .split(/\r?\n/)
          .map((x) => x.trim())
          .filter((x) => x === '0' || x === '1')
        resolve(err || v.length !== 2 ? null : [v[0] === '1', v[1] === '1'])
      }
    )
  })
}

function canBindLoopback(): Promise<boolean> {
  return new Promise((resolve) => {
    const s = createServer()
    s.unref()
    s.once('error', () => resolve(false))
    s.listen(0, '127.0.0.1', () => s.close(() => resolve(true)))
  })
}

function runServerHelp(serverPath: string): Promise<{ code: number | null; output: string[] }> {
  return new Promise((resolve) => {
    execFile(serverPath, ['--help'], { cwd: dirname(serverPath), windowsHide: true, timeout: 15_000 }, (err, stdout, stderr) => {
      const output = `${stdout ?? ''}\n${stderr ?? ''}`
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)
        .slice(-24)
      const code = err ? (typeof (err as { code?: unknown }).code === 'number' ? ((err as { code: number }).code as number) : null) : 0
      if (err && code === null) output.push(err.message)
      resolve({ code, output })
    })
  })
}

export function systemPreflightDeps(): PreflightDeps {
  return {
    platform: process.platform,
    osRelease: release(),
    system32: join(process.env.SystemRoot ?? 'C:\\Windows', 'System32'),
    exists: existsSync,
    cpuFeatures: () => (process.platform === 'win32' ? cpuFeatures() : Promise.resolve(null)),
    canBindLoopback,
    runServerHelp
  }
}
