import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const ROOT = join(__dirname, '..')
const { build } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'))

describe('the Windows package', () => {
  it('carries onnxruntime for Windows x64 only', () => {
    expect(build.win.files).toEqual(
      expect.arrayContaining(['!node_modules/onnxruntime-node/bin/napi-v6/{darwin,linux}/**', '!node_modules/onnxruntime-node/bin/napi-v6/win32/arm64/**'])
    )
    expect(build.win.files.filter((f: string) => /win32(?!\/arm64)/.test(f))).toEqual([])
    expect(build.asarUnpack).toContain('node_modules/onnxruntime-node/**')
    // Fails when a new onnxruntime moves its libraries, so that the exclusions do not silently stop working.
    expect(existsSync(join(ROOT, 'node_modules/onnxruntime-node/bin/napi-v6/win32/x64/onnxruntime_binding.node'))).toBe(true)
  })

  it('does not pick up the sources', () => {
    // electron-builder packs the whole project when the files of a platform are only exclusions.
    for (const f of build.files) expect(build.win.files).toContain(f)
  })
})
