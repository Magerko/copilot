import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DEBUG_SWITCHES, forbiddenSwitch, ignoreDevServer, LAUNCHER_SWITCHES } from '../src/main/lockdown'

const ROOT = join(__dirname, '..')
const host = (appPath: string, ...switches: string[]) => ({
  getAppPath: () => appPath,
  commandLine: { hasSwitch: (name: string) => switches.includes(name) }
})
const ASAR = 'C:\\Programs\\Copilot\\resources\\app.asar'

describe('switches that let foreign code in', () => {
  it('stop the released app', () => {
    for (const s of [...DEBUG_SWITCHES, ...LAUNCHER_SWITCHES]) expect(forbiddenSwitch(host(ASAR, 'mute-audio', s))).toBe(s)
    expect(DEBUG_SWITCHES).toEqual(expect.arrayContaining(['remote-debugging-port', 'remote-debugging-pipe', 'remote-allow-origins']))
    expect(forbiddenSwitch(host(ASAR, 'mute-audio'))).toBeNull()
  })

  it('stay available in development', () => {
    expect(forbiddenSwitch(host('E:\\src\\copilot', 'remote-debugging-port'))).toBeNull()
  })

  it('are checked before anything else runs', () => {
    const code = readFileSync(join(ROOT, 'src/main/index.ts'), 'utf8').replaceAll('\r\n', '\n')
    const body = code.slice(code.search(/^app\.|^if \(/m))
    expect(body.startsWith('if (forbiddenSwitch(app)) process.exit(1)\nignoreDevServer(app, process.env)')).toBe(true)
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
