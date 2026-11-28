import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { migrateAccelerator, normalizeAccelerator } from '../src/shared/shortcuts'
import { SettingsStore } from '../src/main/storage/settings'

describe('shortcuts recorded by 0.2.0 on a Cyrillic layout', () => {
  it('map to the Latin key at the same place on the keyboard', () => {
    expect(migrateAccelerator('Control+Alt+Р')).toBe('Control+Alt+H')
    expect(migrateAccelerator('Control+Alt+р')).toBe('Control+Alt+H')
    expect(migrateAccelerator('Control+Alt+Ы')).toBe('Control+Alt+S')
    expect(migrateAccelerator('Control+Shift+Й')).toBe('Control+Shift+Q')
    expect(migrateAccelerator('Alt+Я')).toBe('Alt+Z')
    expect(migrateAccelerator('Control+Б')).toBe('Control+,')
    expect(migrateAccelerator('Control+Х')).toBe('Control+[')
    expect(migrateAccelerator('Control+Ё')).toBe('Control+`')
  })

  it('cover the Ukrainian letters that sit on other keys', () => {
    expect(migrateAccelerator('Control+Alt+І')).toBe('Control+Alt+S')
    expect(migrateAccelerator('Control+Alt+Ї')).toBe('Control+Alt+]')
    expect(migrateAccelerator('Control+Alt+Є')).toBe("Control+Alt+'")
  })

  it('leave working accelerators alone', () => {
    for (const a of ['Control+Alt+H', 'Control+Alt+Enter', 'F9', 'Control+Alt+,', 'Control+num5', 'Alt+Shift+F5']) expect(migrateAccelerator(a)).toBe(a)
  })

  it('are rewritten in the settings file on start, other bindings untouched', () => {
    const dir = mkdtempSync(join(tmpdir(), 'copilot-keys-'))
    try {
      const file = join(dir, 's.json')
      writeFileSync(file, JSON.stringify({ onboarded: true, uiLang: 'ru', shortcuts: { toggleOverlay: 'Control+Alt+Р', panic: 'F8' } }))
      const store = new SettingsStore(file, join(dir, 'p.json'))
      expect(store.get().shortcuts.toggleOverlay).toBe('Control+Alt+H')
      expect(store.get().shortcuts.panic).toBe('F8')
      expect(store.get().shortcuts.answerNow).toBe('Control+Alt+Enter')
      expect(JSON.parse(readFileSync(file, 'utf8')).shortcuts.toggleOverlay).toBe('Control+Alt+H')
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('do not touch the file when there is nothing to migrate', () => {
    const dir = mkdtempSync(join(tmpdir(), 'copilot-keys-'))
    try {
      const file = join(dir, 's.json')
      const text = JSON.stringify({ onboarded: true, uiLang: 'ru', shortcuts: { panic: 'F8' } })
      writeFileSync(file, text)
      new SettingsStore(file, join(dir, 'p.json'))
      expect(readFileSync(file, 'utf8')).toBe(text)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('comparing accelerators', () => {
  it('ignores case, modifier order and aliases', () => {
    expect(normalizeAccelerator('Control+Alt+H')).toBe(normalizeAccelerator('alt+ctrl+h'))
    expect(normalizeAccelerator('CommandOrControl+Shift+1')).toBe(normalizeAccelerator('Shift+Control+1'))
    expect(normalizeAccelerator('Control+Alt+H')).not.toBe(normalizeAccelerator('Control+Alt+L'))
  })
})
