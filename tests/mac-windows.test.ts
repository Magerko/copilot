import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const made = vi.hoisted(() => ({ options: [] as Record<string, unknown>[], calls: [] as [string, ...unknown[]][] }))
vi.mock('electron', () => {
  class BrowserWindow {
    constructor(options: Record<string, unknown>) {
      made.options.push(options)
      return new Proxy(this, { get: (_t, name) => (...args: unknown[]) => void made.calls.push([String(name), ...args]) })
    }
  }
  const area = { x: 0, y: 0, width: 1920, height: 1080 }
  return { BrowserWindow, screen: { getPrimaryDisplay: () => ({ workArea: area }), getAllDisplays: () => [{ workArea: area }] } }
})

import { runDiagnostics } from '../src/main/diagnostics'
import { DEFAULT_SETTINGS } from '../src/main/storage/settings'
import { SecretStore } from '../src/main/storage/secrets'
import { createOverlay, displayProtectionSupported } from '../src/main/windows/windows'
import { setLang } from '../src/shared/i18n'

const on = (p: NodeJS.Platform) => vi.stubGlobal('process', Object.create(process, { platform: { value: p } }))

beforeEach(() => {
  setLang('ru')
  made.options.length = made.calls.length = 0
})
afterEach(() => vi.unstubAllGlobals())

describe('capture protection', () => {
  it('is available on macOS and on Windows 10 2004 or newer', () => {
    expect(displayProtectionSupported('darwin', '25.0.0')).toBe(true)
    expect(displayProtectionSupported('win32', '10.0.19041')).toBe(true)
    expect(displayProtectionSupported('win32', '10.0.18363')).toBe(false)
    expect(displayProtectionSupported('linux', '6.8.0')).toBe(false)
  })
})

describe('the overlay window', () => {
  const overlay = (p: NodeJS.Platform) => {
    on(p)
    createOverlay(DEFAULT_SETTINGS.overlay)
    return made.calls.map(([name]) => name)
  }

  it('follows full-screen apps on macOS and stays an ordinary app in the Dock', () => {
    overlay('darwin')
    expect(made.calls).toContainEqual(['setVisibleOnAllWorkspaces', true, { visibleOnFullScreen: true, skipTransformProcessType: true }])
    expect(made.options[0]).toMatchObject({ focusable: false, acceptFirstMouse: true })
  })

  it('is set up as before on Windows', () => {
    expect(overlay('win32')).toEqual(['setAlwaysOnTop', 'loadFile'])
    expect(made.options[0]).toMatchObject({ focusable: false, skipTaskbar: true, transparent: true })
  })
})

describe('texts about key storage and protection', () => {
  const diagnostics = async (p: NodeJS.Platform, secretsOk = true) => {
    on(p)
    const r = await runDiagnostics({
      settings: DEFAULT_SETTINGS,
      registry: { resolve: () => null },
      asr: { status: { binary: false, modelPresent: false } },
      ocr: { installed: () => false },
      secretsOk,
      shortcutConflicts: [],
      protectionSupported: true,
      db: { sql: { prepare: () => ({ get: () => ({ quick_check: 'ok' }) }) } },
      guard: {}
    } as never)
    return r.checks.filter((c) => c.id === 'secrets' || c.id === 'protection')
  }
  const noCipher = () =>
    new SecretStore('nonexistent/secrets.bin', { available: () => false, encrypt: () => Buffer.alloc(0), decrypt: () => '' }).set('id', 'key')

  it('do not mention Windows on macOS', async () => {
    const text = JSON.stringify(await diagnostics('darwin'))
    expect(text).not.toMatch(/Windows|DPAPI|WDA_/)
    expect(text).toMatch(/Связка ключей.*NSWindowSharingNone/)
    expect(noCipher).toThrow('Системное шифрование (Связка ключей) недоступно — ключ не сохранён')
  })

  it('are the same as before on Windows', async () => {
    const [secrets, protection] = await diagnostics('win32')
    expect(secrets).toMatchObject({ label: 'Хранилище ключей (DPAPI)', ok: true, detail: 'Ключи шифруются системой Windows под вашей учётной записью' })
    expect(protection.detail).toMatch(/^Системный флаг WDA_EXCLUDEFROMCAPTURE доступен/)
    expect((await diagnostics('win32', false))[0].detail).toBe('Шифрование недоступно — ключи не сохраняются')
    expect(noCipher).toThrow('Системное шифрование (DPAPI) недоступно — ключ не сохранён')
  })
})
