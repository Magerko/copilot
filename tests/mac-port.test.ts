import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AsrAssets, MAC_INSTALL_HINT } from '../src/main/asr/assets'
import { checkEnvironment, checkServer, type PreflightDeps } from '../src/main/asr/preflight'
import { diagnoseWhisperFailure } from '../src/main/asr/whisper'
import { setLang } from '../src/shared/i18n'

setLang('ru')

const fetchSpy = vi.fn(() => Promise.reject(new Error('no network in tests')))
const noFetch = fetchSpy as never
// A Mac that runs these tests may have a real Homebrew engine, so there "not found" is not null.
const homebrew = ['/opt/homebrew/bin', '/usr/local/bin'].map((d) => join(d, 'whisper-server')).find((p) => existsSync(p)) ?? null

let root: string
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'copilot-asr-'))
  fetchSpy.mockClear()
})
afterEach(() => {
  rmSync(root, { recursive: true, force: true })
  vi.unstubAllGlobals()
})

function exe(dir: string, name = 'whisper-server'): string {
  mkdirSync(dir, { recursive: true })
  const p = join(dir, name)
  writeFileSync(p, '#!/bin/sh\n')
  chmodSync(p, 0o755)
  return p
}

const onMac = (path = '') => new AsrAssets(join(root, 'asr'), noFetch, 'darwin', { PATH: path })
const onWindows = (path = '') => new AsrAssets(join(root, 'asr'), noFetch, 'win32', { PATH: path })

describe('the speech engine on macOS', () => {
  it('is found on PATH, for any backend', () => {
    const server = exe(join(root, 'bin'))
    const a = onMac(['/nonexistent', join(root, 'bin')].join(delimiter))
    expect(a.serverPath('cpu')).toBe(server)
    expect(a.serverPath('cuda')).toBe(server)
  })

  it('is taken from <userData>/asr/metal first', () => {
    exe(join(root, 'bin'))
    const own = exe(join(root, 'asr', 'metal', 'build', 'bin'))
    expect(onMac(join(root, 'bin')).serverPath('cpu')).toBe(own)
  })

  it('is not a directory or the Windows binary', () => {
    mkdirSync(join(root, 'bin', 'whisper-server'), { recursive: true })
    mkdirSync(join(root, 'asr', 'metal', 'whisper-server'), { recursive: true })
    exe(join(root, 'asr', 'cpu', 'Release'), 'whisper-server.exe')
    expect(onMac(join(root, 'bin')).serverPath('cpu')).toBe(homebrew)
  })

  it('is not taken from a relative PATH entry', () => {
    // The entries resolve against the working directory, so the server has to sit under it.
    const rel = `zzbin-${process.pid}`
    exe(join(process.cwd(), rel))
    try {
      expect(onMac(['.', rel, ''].join(delimiter)).serverPath('cpu')).toBe(homebrew)
      expect(onMac(join(process.cwd(), rel)).serverPath('cpu')).toBe(join(process.cwd(), rel, 'whisper-server'))
    } finally {
      rmSync(join(process.cwd(), rel), { recursive: true, force: true })
    }
  })

  it.skipIf(process.platform === 'win32')('is not a file without the executable bit', () => {
    mkdirSync(join(root, 'bin'))
    writeFileSync(join(root, 'bin', 'whisper-server'), '', { mode: 0o644 })
    expect(onMac(join(root, 'bin')).serverPath('cpu')).toBe(homebrew)
  })

  it('is never downloaded: the error says how to install it', async () => {
    await expect(onMac().downloadBinary('cpu', () => {})).rejects.toThrow(MAC_INSTALL_HINT)
    expect(MAC_INSTALL_HINT).toContain('brew install whisper-cpp')
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  it('passes the environment check without Windows probes', async () => {
    const never = () => {
      throw new Error('a Windows probe ran')
    }
    const deps: PreflightDeps = {
      platform: 'darwin',
      osRelease: '25.1.0',
      system32: '/nonexistent',
      exists: never,
      cpuFeatures: never,
      canBindLoopback: async () => true,
      runServerHelp: async () => ({ code: 0, output: [] })
    }
    const r = await checkEnvironment(deps)
    expect(r.issues).toEqual([])
    expect(r.facts).toMatchObject({ avx: 'unknown', vcRuntime: 'unknown', missingDlls: [], windowsBuild: null, loopbackPort: 'ok' })
    expect(await checkServer(deps, '/opt/homebrew/bin/whisper-server')).toEqual([])
  })

  it('is told apart from a bad model when it crashes', () => {
    const metal = ['ggml_metal_init: allocating', 'ggml_metal_init: picking default device: Apple M2']
    expect(diagnoseWhisperFailure(null, metal, 'darwin')).toBeNull()
    expect(diagnoseWhisperFailure(null, [...metal, 'whisper_init: failed to load model'], 'darwin')).toMatch(/файл модели/)
    expect(diagnoseWhisperFailure(null, ['dyld[1]: Library not loaded: @rpath/libggml.0.dylib'], 'darwin')).toMatch(/brew reinstall whisper-cpp/)
  })
})

describe('the speech engine on Windows', () => {
  it('is looked up and diagnosed as before', () => {
    exe(join(root, 'bin'))
    exe(join(root, 'asr', 'metal'))
    expect(onWindows(join(root, 'bin')).serverPath('cpu')).toBeNull()
    const server = exe(join(root, 'asr', 'cpu', 'Release'), 'whisper-server.exe')
    expect(onWindows().serverPath('cpu')).toBe(server)
    expect(onWindows().serverPath('cuda')).toBeNull()
    expect(diagnoseWhisperFailure(1, ['ggml_backend_load failed'], 'win32')).toMatch(/файл модели/)
    expect(diagnoseWhisperFailure(1, ['Library not loaded'], 'win32')).toBeNull()
  })

  it('is still downloaded from the release', async () => {
    await expect(onWindows().downloadBinary('cpu', () => {})).rejects.toThrow('no network in tests')
    expect(fetchSpy).toHaveBeenCalledWith(expect.stringContaining('whisper-bin-x64.zip'), expect.anything())
  })
})

describe('model labels', () => {
  const load = async (platform: NodeJS.Platform) => {
    vi.resetModules()
    vi.stubGlobal('process', Object.create(process, { platform: { value: platform } }))
    return import('../src/main/asr/assets')
  }

  it('do not mention NVIDIA or the CPU on macOS', async () => {
    const { MODELS } = await load('darwin')
    expect(Object.values(MODELS).map((m) => m.label)).toEqual(['Base', 'Small', 'Large v3 Turbo'])
  })

  it('are the same as before on Windows', async () => {
    const { MODELS } = await load('win32')
    expect(MODELS.turbo.label).toBe('Large v3 Turbo — лучшая точность, нужна NVIDIA')
  })
})
