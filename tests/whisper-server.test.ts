import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { WhisperSidecar } from '../src/main/asr/whisper'

// Runs against a real whisper-server only when one is pointed to, e.g.
// COPILOT_WHISPER_SERVER=%APPDATA%\copilot\asr\cpu\Release\whisper-server.exe COPILOT_WHISPER_MODEL=...\ggml-base.bin
// COPILOT_WHISPER_WAV (16 kHz mono 16-bit) adds a check that real speech is still recognized.
const server = process.env.COPILOT_WHISPER_SERVER ?? ''
const model = process.env.COPILOT_WHISPER_MODEL ?? ''
const wav = process.env.COPILOT_WHISPER_WAV ?? ''

function form(fields: Record<string, string | Blob>): FormData {
  const f = new FormData()
  for (const [k, v] of Object.entries(fields)) f.append(k, v)
  return f
}

describe.skipIf(!existsSync(server) || !existsSync(model))('real whisper-server', () => {
  it('serves only requests that know the secret prefix', async () => {
    const sc = new WhisperSidecar({ serverPath: server, modelPath: model, threads: 4 }, fetch)
    await sc.start()
    try {
      const base = (sc as unknown as { base: string }).base
      expect(base).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/[0-9a-f]{32}$/)
      const origin = new URL(base).origin
      const audio = new Blob([new Uint8Array(readFileSync(wav || model).subarray(0, 44))], { type: 'audio/wav' })

      // A stranger that found the port, with or without a browser Origin, gets nothing.
      for (const path of ['/inference', '/load', '/abc/inference']) {
        const r = await fetch(`${origin}${path}`, {
          method: 'POST',
          headers: { Origin: 'https://evil.example' },
          body: form(path.endsWith('load') ? { model: 'C:/Windows/win.ini' } : { file: audio })
        })
        expect(r.status, path).toBe(404)
      }
      expect((await fetch(`${origin}/health`)).status).toBe(404)
      expect((await fetch(`${origin}/`)).status).toBe(404)
      expect(sc.running).toBe(true)

      const silence = await sc.transcribe(new Int16Array(16000), 'en', '')
      expect(typeof silence.text).toBe('string')
      if (wav) {
        const file = readFileSync(wav)
        const pcm = Buffer.from(file.subarray(file.indexOf('data') + 8))
        const r = await sc.transcribe(new Int16Array(pcm.buffer, pcm.byteOffset, pcm.byteLength >> 1), 'auto', '')
        expect(r.text.length).toBeGreaterThan(10)
      }
    } finally {
      sc.stop()
    }
  }, 60_000)
})
