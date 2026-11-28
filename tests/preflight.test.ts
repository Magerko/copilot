import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { checkEnvironment, checkServer, parseCpuProbe, systemPreflightDeps, VC_DLLS, type PreflightDeps } from '../src/main/asr/preflight'

const helper = resolve('resources/bin/loopback.exe')

function deps(o: Partial<PreflightDeps> & { files?: string[] } = {}): PreflightDeps {
  const files = new Set((o.files ?? VC_DLLS.map((f) => `C:\\Windows\\System32\\${f}`)).map((f) => f.toLowerCase()))
  return {
    platform: 'win32',
    osRelease: '10.0.22631',
    system32: 'C:\\Windows\\System32',
    exists: (p) => files.has(p.replace(/\//g, '\\').toLowerCase()),
    cpuFeatures: async () => [true, true],
    canBindLoopback: async () => true,
    runServerHelp: async () => ({ code: 0, output: ['usage: whisper-server [options]'] }),
    ...o
  }
}

describe('ASR environment check before downloads', () => {
  it('passes a normal Windows 11 machine', async () => {
    const r = await checkEnvironment(deps())
    expect(r.issues).toEqual([])
    expect(r.facts).toMatchObject({ avx: 'ok', avx2: 'ok', vcRuntime: 'ok', loopbackPort: 'ok', windowsBuild: 22631 })
  })

  it('blocks a CPU without AVX', async () => {
    const r = await checkEnvironment(deps({ cpuFeatures: async () => [false, false] }))
    expect(r.issues).toEqual([expect.objectContaining({ id: 'avx', fatal: true })])
  })

  it('does not trust the AVX flag on Windows older than 2004', async () => {
    const r = await checkEnvironment(deps({ osRelease: '10.0.18363', cpuFeatures: async () => [false, false] }))
    expect(r.facts.avx).toBe('unknown')
    expect(r.issues).toEqual([])
  })

  it('treats a failed CPU probe as unknown, not as a failure', async () => {
    const r = await checkEnvironment(deps({ cpuFeatures: async () => null }))
    expect(r.facts.avx).toBe('unknown')
    expect(r.issues).toEqual([])
  })

  it('warns early about a missing VC++ runtime but does not block yet', async () => {
    const r = await checkEnvironment(deps({ files: [] }))
    expect(r.facts.missingDlls).toEqual(VC_DLLS)
    expect(r.issues).toEqual([expect.objectContaining({ id: 'vcredist', fatal: false })])
  })

  it('blocks when no loopback port can be opened', async () => {
    const r = await checkEnvironment(deps({ canBindLoopback: async () => false }))
    expect(r.issues).toEqual([expect.objectContaining({ id: 'port', fatal: true })])
  })

  it('skips Windows-only checks elsewhere', async () => {
    const r = await checkEnvironment(deps({ platform: 'linux', files: [] }))
    expect(r.issues).toEqual([])
    expect(r.facts.vcRuntime).toBe('unknown')
  })
})

describe('engine test run before the model download', () => {
  const server = 'C:\\data\\asr\\cpu\\Release\\whisper-server.exe'

  it('passes when the server prints its help', async () => {
    expect(await checkServer(deps(), server)).toEqual([])
  })

  it('blocks on the DLL-not-found exit code when the runtime is missing', async () => {
    const issues = await checkServer(deps({ files: [], runServerHelp: async () => ({ code: -1073741515, output: [] }) }), server)
    expect(issues).toEqual([expect.objectContaining({ id: 'vcredist', fatal: true })])
  })

  it('accepts runtime files shipped next to the server', async () => {
    const files = VC_DLLS.map((f) => `C:\\data\\asr\\cpu\\Release\\${f}`)
    expect(await checkServer(deps({ files }), server)).toEqual([])
  })

  it('explains other crashes with the existing diagnosis', async () => {
    const issues = await checkServer(deps({ runServerHelp: async () => ({ code: 0xc000001d, output: ['Illegal instruction'] }) }), server)
    expect(issues).toEqual([expect.objectContaining({ id: 'server', fatal: true })])
    expect(issues[0].message).toMatch(/AVX/)
  })

  it('does not block on an unexplained non-zero exit', async () => {
    expect(await checkServer(deps({ runServerHelp: async () => ({ code: 1, output: ['unknown argument'] }) }), server)).toEqual([])
  })
})

describe('CPU probe output', () => {
  it('reads the helper JSON', () => {
    expect(parseCpuProbe('{"avx":true,"avx2":false}\r\n')).toEqual([true, false])
  })

  it('treats anything else as unknown', () => {
    for (const out of ['', '1\r\n1', '{"avx":1,"avx2":1}', '{"avx":true}', 'Expected --list, --cpu or --capture']) expect(parseCpuProbe(out)).toBeNull()
  })
})

describe.skipIf(process.platform !== 'win32')('real probes on this Windows machine', () => {
  it('answer without throwing', async () => {
    const r = await checkEnvironment(systemPreflightDeps(helper))
    expect(['ok', 'fail']).toContain(r.facts.loopbackPort)
    expect(['ok', 'fail', 'unknown']).toContain(r.facts.avx)
    // a node binary stands in for whisper-server: it understands --help and exits 0
    expect(await checkServer(systemPreflightDeps(helper), process.execPath)).toEqual([])
  })

  it('reads AVX from the shipped helper, without PowerShell', async ({ skip }) => {
    if (!existsSync(helper)) skip()
    expect(execFileSync(helper, ['--cpu'], { encoding: 'utf8' }).trim()).toMatch(/^\{"avx":(true|false),"avx2":(true|false)\}$/)
    const f = await systemPreflightDeps(helper).cpuFeatures()
    expect(f).toEqual([expect.any(Boolean), expect.any(Boolean)])
    if (f![1]) expect(f![0]).toBe(true)
  })

  it('answers unknown when the helper is missing', async () => {
    expect(await systemPreflightDeps(resolve('resources/bin/missing.exe')).cpuFeatures()).toBeNull()
  })
})
