import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '..')

describe('electron fuses', () => {
  it('close the ways to run foreign code as Copilot', () => {
    const { build } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))
    expect(build.electronFuses).toEqual({
      runAsNode: false,
      enableNodeOptionsEnvironmentVariable: false,
      enableNodeCliInspectArguments: false,
      enableEmbeddedAsarIntegrityValidation: true,
      onlyLoadAppFromAsar: true
    })
  })

  it('nothing in main relies on Copilot.exe acting as Node', () => {
    const files = readdirSync(join(ROOT, 'src/main'), { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts'))
    expect(files.length).toBeGreaterThan(20)
    for (const f of files) {
      const code = readFileSync(join(ROOT, 'src/main', f), 'utf8')
      // A utility process is not affected by the RunAsNode fuse.
      expect(code.replaceAll('utilityProcess.fork(', ''), f).not.toMatch(/ELECTRON_RUN_AS_NODE|process\.execPath|\bfork\(/)
    }
  })
})
