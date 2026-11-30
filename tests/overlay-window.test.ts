import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const src = (p: string) => readFileSync(join(__dirname, '../src', p), 'utf8')

describe('overlay font scale', () => {
  it('is set on <html> only, so nothing below may set it again', () => {
    expect(src('renderer/overlay/Overlay.tsx')).toContain("document.documentElement.style.setProperty('--fs'")
    for (const css of ['renderer/overlay/overlay.css', 'renderer/styles.css']) expect(src(css)).not.toMatch(/--fs\s*:/)
  })
})
