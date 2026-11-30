import { describe, expect, it, vi } from 'vitest'

// keys.ts reads the platform from the preload bridge at import time.
async function load(platform: string) {
  vi.resetModules()
  vi.stubGlobal('window', { km: { platform } })
  return import('../src/renderer/lib/keys')
}

const ev = (o: Partial<KeyboardEvent>) => ({ ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, key: '', code: '', ...o })

describe('shortcut display', () => {
  it('uses macOS symbols on darwin', async () => {
    const { pretty } = await load('darwin')
    expect(pretty('Control+Alt+H')).toBe('⌃⌥H')
    expect(pretty('Control+Alt+Backspace')).toBe('⌃⌥⌫')
    expect(pretty('Control+Alt+Shift+Command+K')).toBe('⌃⌥⇧⌘K')
    expect(pretty('CommandOrControl+Up')).toBe('⌘↑')
  })

  it('keeps the old Windows names', async () => {
    const { pretty } = await load('win32')
    expect(pretty('Control+Alt+H')).toBe('Ctrl + Alt + H')
    expect(pretty('Control+Alt+Backspace')).toBe('Ctrl + Alt + Backspace')
    expect(pretty('Super+Up')).toBe('Win + Up')
  })
})

describe('shortcut recording', () => {
  it('records Latin letters on a Cyrillic layout', async () => {
    const { toAccelerator } = await load('win32')
    expect(toAccelerator(ev({ ctrlKey: true, altKey: true, key: 'р', code: 'KeyH' }))).toBe('Control+Alt+H')
    expect(toAccelerator(ev({ ctrlKey: true, altKey: true, key: 'ы', code: 'KeyS' }))).toBe('Control+Alt+S')
  })

  it('records punctuation by its physical key, not the layout character', async () => {
    const { toAccelerator } = await load('win32')
    expect(toAccelerator(ev({ ctrlKey: true, key: 'б', code: 'Comma' }))).toBe('Control+,')
    expect(toAccelerator(ev({ ctrlKey: true, altKey: true, key: 'х', code: 'BracketLeft' }))).toBe('Control+Alt+[')
  })

  it('records digits without the shifted symbol', async () => {
    const { toAccelerator } = await load('win32')
    expect(toAccelerator(ev({ ctrlKey: true, shiftKey: true, key: '!', code: 'Digit1' }))).toBe('Control+Shift+1')
    expect(toAccelerator(ev({ ctrlKey: true, key: '5', code: 'Numpad5' }))).toBe('Control+num5')
  })

  it('reads the physical key when Option changes the character on macOS', async () => {
    const { toAccelerator } = await load('darwin')
    expect(toAccelerator(ev({ altKey: true, ctrlKey: true, key: '˙', code: 'KeyH' }))).toBe('Control+Alt+H')
  })

  it('records the Windows key as Super and ⌘ as Command', async () => {
    expect((await load('win32')).toAccelerator(ev({ metaKey: true, key: 'k', code: 'KeyK' }))).toBe('Super+K')
    expect((await load('darwin')).toAccelerator(ev({ metaKey: true, key: 'k', code: 'KeyK' }))).toBe('Command+K')
    expect((await load('darwin')).toAccelerator(ev({ ctrlKey: true, altKey: true, shiftKey: true, metaKey: true, key: '˚', code: 'KeyK' }))).toBe(
      'Control+Alt+Shift+Command+K'
    )
  })

  it('keeps named keys working as before', async () => {
    const { toAccelerator } = await load('win32')
    expect(toAccelerator(ev({ ctrlKey: true, altKey: true, key: 'Enter', code: 'Enter' }))).toBe('Control+Alt+Enter')
    expect(toAccelerator(ev({ ctrlKey: true, altKey: true, key: 'Backspace', code: 'Backspace' }))).toBe('Control+Alt+Backspace')
    expect(toAccelerator(ev({ ctrlKey: true, altKey: true, key: 'ArrowUp', code: 'ArrowUp' }))).toBe('Control+Alt+Up')
    expect(toAccelerator(ev({ ctrlKey: true, key: 'Home', code: 'Home' }))).toBe('Control+Home')
  })

  it('ignores bare modifiers, plain letters and keys it cannot name', async () => {
    const { toAccelerator } = await load('win32')
    expect(toAccelerator(ev({ ctrlKey: true, key: 'Control', code: 'ControlLeft' }))).toBeNull()
    expect(toAccelerator(ev({ key: 'h', code: 'KeyH' }))).toBeNull()
    expect(toAccelerator(ev({ key: 'F5', code: 'F5' }))).toBe('F5')
    expect(toAccelerator(ev({ ctrlKey: true, key: 'ё', code: 'IntlRo' }))).toBeNull()
  })
})
