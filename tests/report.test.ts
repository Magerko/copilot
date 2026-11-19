import { describe, expect, it } from 'vitest'
import { newIssueUrl, REPO_URL } from '../src/shared/links'
import { buildReport, type ReportInput } from '../src/main/report'
import { registerSecret, unregisterSecret } from '../src/main/storage/redact'

const base: ReportInput = {
  version: '0.3.0',
  electron: '45.1.0',
  platform: 'win32',
  osRelease: '10.0.22631',
  arch: 'x64',
  cpu: 'Intel(R) Core(TM) i5-8250U',
  cores: 8,
  ramGb: 16,
  homeDir: 'C:\\Users\\alice',
  nvidia: false,
  asr: { binary: true, model: 'base', modelPresent: true, running: false, lastLatencyMs: null, download: null, error: 'whisper-server завершился при запуске' },
  asrBackend: 'cpu',
  asrThreads: 6,
  env: { windowsBuild: 22631, avx: 'ok', avx2: 'fail', vcRuntime: 'fail', missingDlls: ['vcruntime140_1.dll'], loopbackPort: 'ok' },
  log: [
    { at: 1, kind: 'asr_exit', data: '{"code":-1073741515,"path":"C:\\\\Users\\\\alice\\\\AppData\\\\Roaming\\\\copilot"}' },
    { at: 2, kind: 'session_question', data: '{"text":"секретный вопрос собеседника"}' },
    { at: 3, kind: 'uncaught', data: 'Error at C:\\Users\\alice\\app.js' }
  ]
}

describe('diagnostics report', () => {
  it('has versions, hardware, ASR state and the environment check', () => {
    const r = buildReport(base)
    expect(r).toContain('Copilot 0.3.0 (Electron 45.1.0)')
    expect(r).toContain('AVX=ok AVX2=fail VC++=fail (missing vcruntime140_1.dll)')
    expect(r).toContain('ASR error: whisper-server завершился при запуске')
  })

  it('keeps only technical events, never conversation text', () => {
    const r = buildReport(base)
    expect(r).toContain('asr_exit')
    expect(r).not.toContain('секретный вопрос')
  })

  it('masks the home folder and known secrets', () => {
    registerSecret('sk-test-1234567890abcdef')
    const r = buildReport({ ...base, asr: { ...base.asr, error: 'key sk-test-1234567890abcdef rejected' } })
    unregisterSecret('sk-test-1234567890abcdef')
    expect(r).not.toContain('alice')
    expect(r).not.toContain('sk-test-1234567890abcdef')
  })
})

describe('issue link', () => {
  it('prefills the issue on the project repository and stays short', () => {
    const url = newIssueUrl('ASR fails', 'x'.repeat(20_000))
    expect(url.startsWith(`${REPO_URL}/issues/new?title=ASR%20fails&body=`)).toBe(true)
    expect(url.length).toBeLessThan(8000)
  })
})
