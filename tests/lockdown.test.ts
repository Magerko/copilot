import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import viteConfig from '../electron.vite.config'
import { DEBUG_SWITCHES, forbiddenSwitch, ignoreDevServer, LAUNCHER_SWITCHES } from '../src/main/lockdown'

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
    const body = code.slice(code.search(/^app\.|^if \(/m))
    expect(body.startsWith('if (forbiddenSwitch(app, __COPILOT_QA__)) process.exit(1)\nignoreDevServer(app, process.env)')).toBe(true)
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

describe('the dev server address', () => {
  it('is ignored by the released app only', () => {
    const env: NodeJS.ProcessEnv = { ELECTRON_RENDERER_URL: 'http://127.0.0.1:1', PATH: 'x' }
    ignoreDevServer(host('E:\\src\\copilot'), env)
    expect(env.ELECTRON_RENDERER_URL).toBe('http://127.0.0.1:1')
    ignoreDevServer(host(ASAR), env)
    expect(env).toEqual({ PATH: 'x' })
  })
})
