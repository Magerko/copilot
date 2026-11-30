import type { AsrStatus } from '@shared/types'
import type { EnvFacts } from './asr/preflight'
import { redact } from './storage/redact'

export interface ReportInput {
  version: string
  electron: string
  platform: string
  osRelease: string
  arch: string
  cpu: string
  cores: number
  ramGb: number
  homeDir: string
  nvidia: boolean | null
  asr: AsrStatus
  asrBackend: string
  asrThreads: number
  env: EnvFacts | null
  log: { at: number; kind: string; data: string }[]
}

// Only technical events: these kinds never carry transcripts, answers or document text.
const KINDS = /^(asr_|audio_error|audio_fallback|loopback_|uncaught|unhandled|display_media_fail|shortcut_conflicts)/

/** Plain-text report for an issue: versions, hardware, ASR state, recent technical events. Keys and the home path are masked. */
export function buildReport(r: ReportInput): string {
  const lines = [
    `Copilot ${r.version} (Electron ${r.electron})`,
    `OS: ${r.platform} ${r.osRelease} ${r.arch}`,
    `CPU: ${r.cpu} · ${r.cores} threads · RAM ${r.ramGb} GB · NVIDIA: ${r.nvidia == null ? '?' : r.nvidia ? 'yes' : 'no'}`,
    `ASR: backend=${r.asrBackend} model=${r.asr.model} threads=${r.asrThreads} engine=${r.asr.binary ? 'installed' : 'missing'} model_file=${r.asr.modelPresent ? 'present' : 'missing'} running=${r.asr.running}${r.asr.lastLatencyMs != null ? ` latency=${r.asr.lastLatencyMs}ms` : ''}`,
    `ASR error: ${r.asr.error ?? '—'}`
  ]
  if (r.env)
    lines.push(
      `Environment: AVX=${r.env.avx} AVX2=${r.env.avx2} VC++=${r.env.vcRuntime}${r.env.missingDlls.length ? ` (missing ${r.env.missingDlls.join(', ')})` : ''} loopback_port=${r.env.loopbackPort} build=${r.env.windowsBuild ?? '?'}`
    )
  else lines.push('Environment: not checked yet (runs when the speech engine is installed)')
  const events = r.log.filter((l) => KINDS.test(l.kind)).slice(0, 20)
  lines.push('', `Recent events (${events.length}):`)
  for (const e of events) lines.push(`${new Date(e.at).toISOString()} ${e.kind} ${e.data.slice(0, 300)}`)
  let out = lines.join('\n')
  if (r.homeDir) out = out.split(r.homeDir).join('~').split(r.homeDir.replace(/\\/g, '\\\\')).join('~')
  return redact(out)
}
