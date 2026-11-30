import { execFile } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { decodeConsole, NativeLoopback, scrubPaths } from '../src/main/audio/loopback'
import { setLang } from '../src/shared/i18n'

// The errors below are asserted in Russian, the language they were written in.
setLang('ru')

const helper = resolve('resources/bin/loopback.exe')
describe.skipIf(process.platform !== 'win32' || !existsSync(helper))('Windows playback loopback', () => {
  it('enumerates render endpoints, rejects a microphone ID and streams 16 kHz mono float frames', async ({ skip }) => {
    const audio = new NativeLoopback(helper)
    const devices = await audio.devices()
    if (!devices.length) skip()
    expect(devices.every((d) => d.id.startsWith('{0.0.0.00000000}.'))).toBe(true)
    await expect(audio.start('invalid', '{0.0.1.00000000}.{microphone}', () => {})).rejects.toThrow('недоступно')
    await expect(audio.start('../invalid-token', devices[0].id, () => {})).rejects.toThrow('Недопустимый ID')
    const samples: Float32Array[] = []
    let failure: string | undefined
    try {
      const started = await audio.start('native-test', devices[0].id, (message) => {
        if (message.pcm) samples.push(new Float32Array(message.pcm))
        failure = message.failed
      })
      expect(started.label).toBe(devices[0].label)
      await expect.poll(() => samples.length, { timeout: 3000 }).toBeGreaterThan(0)
      expect(samples.every((frame) => frame.length === 320 && frame.every(Number.isFinite))).toBe(true)
      expect(failure).toBeUndefined()
    } finally {
      await audio.stop('native-test')
      audio.stopAll()
    }
  })
})

it('cancels a pending device lookup when the capture owner closes', async () => {
  const audio = new NativeLoopback(helper)
  let resolveDevices!: (devices: { id: string; label: string }[]) => void
  vi.spyOn(audio, 'devices').mockReturnValueOnce(
    new Promise((resolve) => {
      resolveDevices = resolve
    })
  )
  const start = audio.start('cancelled', 'output', () => {})
  audio.stopAll()
  resolveDevices([{ id: 'output', label: 'Headphones' }])
  await expect(start).rejects.toThrow('Захват отменён')
})

describe('helper failures', () => {
  const logged: unknown[] = []
  const log = (_kind: string, data: unknown) => void logged.push(data)

  it('says the helper is missing by file name only', async () => {
    const audio = new NativeLoopback('C:\\Users\\someone\\AppData\\Local\\Programs\\Copilot\\resources\\loopback.exe', log)
    const err = await audio.devices().catch((e: Error) => e)
    if (process.platform !== 'win32') return
    expect((err as Error).message).toBe('помощник loopback.exe не найден')
    expect(await audio.tryStart('t', 'output', () => {})).toEqual({ failed: 'helper_missing' })
    expect(JSON.stringify(logged)).not.toContain('someone')
  })

  it.skipIf(process.platform !== 'win32')('reports a helper that starts and fails without its raw output', async () => {
    // node rejects the unknown flag and exits with a code, like a helper that crashes on start.
    const audio = new NativeLoopback(process.execPath, log)
    const err = (await audio.devices().catch((e: Error) => e)) as Error
    expect(err.message).toBe('помощник loopback.exe не запускается или завершился с ошибкой')
    expect(await audio.tryStart('t', 'output', () => {})).toEqual({ failed: 'helper_failed' })
    expect(JSON.stringify(logged)).not.toContain('Users')
  })

  it.skipIf(process.platform !== 'win32')('treats a file Windows refuses to run as a helper failure, both when listing and when capturing', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'copilot-helper-'))
    try {
      const broken = join(dir, 'loopback.exe')
      writeFileSync(broken, 'not an executable')
      const audio = new NativeLoopback(broken, log)
      expect(await audio.tryStart('t', 'output', () => {})).toEqual({ failed: 'helper_failed' })
      vi.spyOn(audio, 'devices').mockResolvedValue([{ id: 'output', label: 'Headphones' }])
      expect(await audio.tryStart('t', 'output', () => {})).toEqual({ failed: 'helper_failed' })
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it.skipIf(process.platform !== 'win32' || !existsSync(helper))('tells a missing device apart from its own failure by the exit code', async () => {
    const code = (args: string[]) => new Promise((done) => execFile(helper, args, { windowsHide: true }, (e) => done(e?.code ?? 0)))
    expect(await code(['--capture', '{0.0.0.00000000}.{no-such-device}'])).toBe(3)
    expect(await code(['--bogus'])).toBe(1)
  })

  it('decodes UTF-8 as is and an OEM console page when the bytes are not UTF-8', () => {
    expect(decodeConsole(Buffer.from('Устройство недоступно', 'utf8'))).toBe('Устройство недоступно')
    // «Необработанное исключение» in cp866, the OEM page of a Russian Windows console.
    const cp866 = Uint8Array.from([0x8d, 0xa5, 0xae, 0xa1, 0xe0, 0xa0, 0xa1, 0xae, 0xe2, 0xa0, 0xad, 0xad, 0xae, 0xa5])
    expect(decodeConsole(cp866, 866)).toBe('Необработанное')
  })

  it('cuts absolute paths down to the file name', () => {
    expect(scrubPaths('Could not load C:\\Users\\Ivan Petrov\\AppData\\x\\loopback.exe now')).toBe('Could not load loopback.exe now')
  })
})
