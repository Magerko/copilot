import type { Lang } from '@shared/types'
import type { FetchFn } from '../providers/adapter'
import { fromHttp } from '../providers/errors'
import { encodeWav, normalizeAsrLang, type WhisperResult } from './whisper'

export const CLOUD_ASR_SECRET_ID = 'asr:cloud'

export interface CloudSttOptions {
  baseUrl: string
  model: string
  apiKey: string | null
}

export function transcriptionsUrl(baseUrl: string): string {
  const clean = baseUrl.trim().replace(/\/+$/, '')
  if (/\/audio\/transcriptions$/i.test(clean)) return clean
  return `${clean}/audio/transcriptions`
}

function buildForm(pcm: Int16Array, language: 'auto' | Lang, model: string, responseFormat: 'verbose_json' | 'json'): FormData {
  const form = new FormData()
  form.append('file', new Blob([new Uint8Array(encodeWav(pcm))], { type: 'audio/wav' }), 'audio.wav')
  form.append('model', model.trim())
  form.append('response_format', responseFormat)
  form.append('temperature', '0')
  if (language !== 'auto') form.append('language', language)
  return form
}

export async function transcribeCloud(
  fetchFn: FetchFn,
  pcm: Int16Array,
  language: 'auto' | Lang,
  opts: CloudSttOptions,
  signal?: AbortSignal
): Promise<WhisperResult> {
  const t0 = Date.now()
  const url = transcriptionsUrl(opts.baseUrl)
  const headers: Record<string, string> = {}
  if (opts.apiKey) headers.authorization = `Bearer ${opts.apiKey}`

  let res = await fetchFn(url, {
    method: 'POST',
    headers,
    body: buildForm(pcm, language, opts.model, 'verbose_json'),
    signal
  })

  if (res.status === 400) {
    const body = await res.text()
    if (/response_format|verbose_json/i.test(body)) {
      res = await fetchFn(url, {
        method: 'POST',
        headers,
        body: buildForm(pcm, language, opts.model, 'json'),
        signal
      })
    } else {
      throw fromHttp(res.status, body, res.headers)
    }
  }

  if (!res.ok) throw fromHttp(res.status, await res.text(), res.headers)

  const j = (await res.json()) as {
    text?: string
    detected_language?: string
    language?: string
    detected_language_probability?: number
    segments?: { text?: string; avg_logprob?: number; no_speech_prob?: number }[]
  }
  const segs = j.segments ?? []
  const noSpeech = segs.length ? Math.min(...segs.map((s) => s.no_speech_prob ?? 0)) : 0
  const avgLogprob = segs.length ? segs.reduce((n, s) => n + (s.avg_logprob ?? 0), 0) / segs.length : 0
  return {
    text: (j.text ?? '').replace(/\s+/g, ' ').trim(),
    lang: normalizeAsrLang(j.detected_language ?? j.language) ?? (language !== 'auto' ? language : null),
    langProb: j.detected_language_probability ?? null,
    noSpeech,
    avgLogprob,
    ms: Date.now() - t0
  }
}
