import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import viteConfig from '../electron.vite.config'
import { bypassProxyForLoopback, DEBUG_SWITCHES, forbiddenSwitch, ignoreDevServer, LAUNCHER_SWITCHES, requireValidCertificates } from '../src/main/lockdown'

const ROOT = join(__dirname, '..')
const { checkQa } = createRequire(__filename)('../scripts/before-pack.cjs') as { checkQa(bundle: string, config: object): void }
const host = (appPath: string, ...switches: string[]) => ({
  getAppPath: () => appPath,
  commandLine: { hasSwitch: (name: string) => switches.includes(name) }
})
const ASAR = 'C:\\Programs\\Copilot\\resources\\app.asar'

describe('switches that let foreign code in', () => {
  it('stop the released app', () => {
    for (const s of [...DEBUG_SWITCHES, ...LAUNCHER_SWITCHES]) expect(forbiddenSwitch(host(ASAR, 'mute-audio', s), false)).toBe(s)
    expect(DEBUG_SWITCHES).toEqual(expect.arrayContaining(['remote-debugging-port', 'remote-debugging-pipe', 'remote-allow-origins']))
    expect(forbiddenSwitch(host(ASAR, 'mute-audio'), false)).toBeNull()
  })

  it('stay available in development', () => {
    expect(forbiddenSwitch(host('E:\\src\\copilot', 'remote-debugging-port'), false)).toBeNull()
  })

  it('leave the debugging port to a QA build, and only that', () => {
    for (const s of DEBUG_SWITCHES) expect(forbiddenSwitch(host(ASAR, s), true)).toBeNull()
    for (const s of LAUNCHER_SWITCHES) expect(forbiddenSwitch(host(ASAR, s), true)).toBe(s)
  })

  it('are checked before anything else runs', () => {
    const code = readFileSync(join(ROOT, 'src/main/index.ts'), 'utf8').replaceAll('\r\n', '\n')
    const body = code.slice(code.search(/^(?!import\b)\w[\w.]*\(|^if \(/m)).replace(/^\/\/.*\n/gm, '')
    expect(body.split('\n').slice(0, 4)).toEqual([
      'bypassProxyForLoopback(process.env)',
      'if (forbiddenSwitch(app, __COPILOT_QA__)) process.exit(1)',
      'ignoreDevServer(app, process.env)',
      'requireValidCertificates(app, process.env)'
    ])
  })
})

describe('a proxy from the environment', () => {
  const LOOPBACK = '127.0.0.1,localhost,[::1]'
  const after = (env: NodeJS.ProcessEnv) => {
    bypassProxyForLoopback(env)
    return env
  }

  it('never gets what goes to this computer', () => {
    expect(after({ PATH: 'x' })).toEqual({ PATH: 'x', no_proxy: LOOPBACK, NO_PROXY: LOOPBACK })
    expect(after({ NO_PROXY: '' })).toMatchObject({ no_proxy: LOOPBACK, NO_PROXY: LOOPBACK })
  })

  it('leaves the exceptions already set as they are', () => {
    expect(after({ NO_PROXY: 'corp.test' })).toEqual({ no_proxy: `corp.test,${LOOPBACK}`, NO_PROXY: `corp.test,${LOOPBACK}` })
    expect(after({ no_proxy: 'a.test', NO_PROXY: 'b.test' })).toEqual({ no_proxy: `a.test,${LOOPBACK}`, NO_PROXY: `b.test,${LOOPBACK}` })
  })

  it('is told once even where the two names are one variable', () => {
    const real = { NO_PROXY: process.env.NO_PROXY, no_proxy: process.env.no_proxy }
    delete process.env.no_proxy
    delete process.env.NO_PROXY
    try {
      process.env.NO_PROXY = 'corp.test'
      bypassProxyForLoopback(process.env)
      expect([process.env.NO_PROXY, process.env.no_proxy]).toEqual([`corp.test,${LOOPBACK}`, `corp.test,${LOOPBACK}`])
    } finally {
      delete process.env.no_proxy
      delete process.env.NO_PROXY
      for (const [k, v] of Object.entries(real)) if (v !== undefined) process.env[k] = v
    }
  })
})

describe('a QA build', () => {
  const mainOf = (mode: string) => (viteConfig as unknown as (env: { mode: string }) => { main: Record<string, never> })({ mode }).main

  it('comes only from its own mode', () => {
    for (const mode of ['production', 'development']) {
      expect(mainOf(mode)).toMatchObject({ define: { __COPILOT_QA__: 'false' }, build: { rollupOptions: { output: {} } } })
      expect(JSON.stringify(mainOf(mode))).not.toContain('copilot-qa-build')
    }
    expect(mainOf('qa')).toMatchObject({
      define: { __COPILOT_QA__: 'true' },
      build: { rollupOptions: { output: { banner: '/* copilot-qa-build */' } } }
    })
  })

  it('is never packaged as a release, nor a release as QA', () => {
    const qa = { extraMetadata: { qa: true } }
    expect(() => checkQa('/* copilot-qa-build */ code', {})).toThrow(/QA build/)
    expect(() => checkQa('code', qa)).toThrow(/release build/)
    checkQa('code', {})
    checkQa('/* copilot-qa-build */ code', qa)
  })

  it('is not what the release workflows make', () => {
    const { scripts, build } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
    for (const s of ['build', 'dist', 'dist:dir', 'dist:mac']) expect(scripts[s]).not.toMatch(/qa/)
    expect(build.beforePack).toBe('scripts/before-pack.cjs')
    expect(build.directories.output).toBe('release')
    for (const f of ['ci.yml', 'release.yml', 'release-mac.yml']) {
      expect(readFileSync(join(ROOT, '.github/workflows', f), 'utf8')).not.toMatch(/dist:qa|mode qa|qa-builder|release-qa/)
    }
  })
})

describe('certificates', () => {
  it('cannot be waved through by the environment in the released app only', () => {
    const env: NodeJS.ProcessEnv = { NODE_TLS_REJECT_UNAUTHORIZED: '0', PATH: 'x' }
    requireValidCertificates(host('E:\\src\\copilot'), env)
    expect(env.NODE_TLS_REJECT_UNAUTHORIZED).toBe('0')
    requireValidCertificates(host(ASAR), env)
    expect(env).toEqual({ PATH: 'x' })
  })
})

describe('the dev server address', () => {
  it('is ignored by the released app only', () => {
    const env: NodeJS.ProcessEnv = { ELECTRON_RENDERER_URL: 'http://127.0.0.1:1', PATH: 'x' }
    ignoreDevServer(host('E:\\src\\copilot'), env)
    expect(env.ELECTRON_RENDERER_URL).toBe('http://127.0.0.1:1')
    ignoreDevServer(host(ASAR), env)
    expect(env).toEqual({ PATH: 'x' })
  })
})
