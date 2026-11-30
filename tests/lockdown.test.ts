import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { DEBUG_SWITCHES, forbiddenSwitch } from '../src/main/lockdown'

const ROOT = join(__dirname, '..')
const host = (appPath: string, ...switches: string[]) => ({
  getAppPath: () => appPath,
  commandLine: { hasSwitch: (name: string) => switches.includes(name) }
})
const ASAR = 'C:\Programs\Copilot\resources\app.asar'

describe('debugging switches', () => {
  it('stop the released app', () => {
    for (const s of DEBUG_SWITCHES) expect(forbiddenSwitch(host(ASAR, 'mute-audio', s))).toBe(s)
    expect(DEBUG_SWITCHES).toEqual(expect.arrayContaining(['remote-debugging-port', 'remote-debugging-pipe', 'remote-allow-origins']))
    expect(forbiddenSwitch(host(ASAR, 'mute-audio'))).toBeNull()
  })

  it('stay available in development', () => {
    expect(forbiddenSwitch(host('E:\src\copilot', 'remote-debugging-port'))).toBeNull()
  })

  it('are checked before anything else runs', () => {
    const code = readFileSync(join(ROOT, 'src/main/index.ts'), 'utf8')
    const body = code.slice(code.search(/^app\.|^if \(/m))
    expect(body.startsWith('if (forbiddenSwitch(app)) process.exit(1)')).toBe(true)
  })
})
