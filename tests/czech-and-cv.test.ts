import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { transcribeCloud, transcriptionsUrl } from '../src/main/asr/cloud'
import { AsrManager } from '../src/main/asr/manager'
import { isHallucination, normalizeAsrLang, WhisperSidecar } from '../src/main/asr/whisper'
import { BudgetManager } from '../src/main/budget/budget'
import { buildPrompt, detectLang } from '../src/main/context/prompt'
import { Bm25Index, chunkText, FULL_CONTEXT_MAX_CHARS, selectKnowledge, type Chunk } from '../src/main/context/retrieval'
import type { ProviderAdapter } from '../src/main/providers/adapter'
import { classify, isExpandRequest, startsQuestion } from '../src/main/session/detector'
import { SessionManager } from '../src/main/session/manager'
import { Db } from '../src/main/storage/db'
import { redact } from '../src/main/storage/redact'
import { DEFAULT_SETTINGS, deepMerge } from '../src/main/storage/settings'
import type { ChatRequest, Profile, ProviderConfig, Settings, StreamChunk } from '../src/shared/types'

const profile: Profile = { id: 'default', name: 'Czech Backend', preset: 'backend', style: 'natural', notes: '' }

describe('Czech question detection', () => {
  it.each([
    'Jak funguje garbage collector v Javě',
    'Co přesně dělá dependency injection',
    'Kde ukládáte tajné klíče v produkci',
    'Kdy má smysl použít index v databázi',
    'Který vzor byste použil pro retry logiku',
    'Která databáze je vhodná pro tuto úlohu',
    'Které metriky sledujete po deploymentu',
    'Jaký je rozdíl mezi procesem a vláknem',
    'Jaká je vaše zkušenost s Kubernetes',
    'Jaké nástroje používáte pro code review',
    'Kolik požadavků za sekundu aplikace zvládne',
    'Kdo u vás řeší incidenty na produkci',
    'Jestli znáte rozdíly mezi REST a gRPC?',
    'Zda jste někdy migroval databázi bez výpadku?',
    'Můžete popsat architekturu vašeho posledního projektu',
    'Mohl byste vysvětlit princip idempotence',
    'Mohla byste uvést příklad náročného bugu',
    'Řekněte mi něco o svých zkušenostech s TypeScriptem',
    'Vysvětlete rozdíl mezi synchronním a asynchronním kódem',
    'Popište jak nasazujete backend do produkce',
    'Máte zkušenost s Kafka nebo RabbitMQ',
    'Pracoval jste s Dockerem v produkčním prostředí',
    'Řešil jste deadlocky',
    'Když spadne databáze, jak postupujete',
    'Pokud selže externí endpoint, co uděláte',
    'Vidím v životopise Python. Popište váš poslední projekt.',
    'Můžeš vysvětlit dependency injection?',
    'Muzes vysvetlit dependency injection',
    'Co je to REST API?',
    'Co to je REST API',
    'Děkuji, můžete prosím vysvětlit dependency injection'
  ])('detects high-confidence Czech question: %s', (text) => {
    expect(classify(text)).toEqual({ kind: 'question', confidence: 'high' })
  })

  it('handles NFD Czech diacritics and leading Whisper dashes', () => {
    const nfd = '- Vysvětlete jak funguje šifrování řetězců s ěščřžýáíéúůďťň'.normalize('NFD')
    expect(classify(nfd)).toEqual({ kind: 'question', confidence: 'high' })
    expect(startsQuestion(nfd)).toBe(true)
  })

  it('separates Czech small talk from real questions', () => {
    expect(classify('Dobrý den, slyšíme se?')).toEqual({ kind: 'small_talk', confidence: 'high' })
    expect(classify('Dobry den, slysime se?')).toEqual({ kind: 'small_talk', confidence: 'high' })
    expect(classify('Vidíte teď moji obrazovku?')).toEqual({ kind: 'small_talk', confidence: 'high' })
    expect(classify('Tak můžeme pomalu začít?')).toEqual({ kind: 'small_talk', confidence: 'high' })
    expect(classify('Ahoj, jak se máte dnes?')).toEqual({ kind: 'small_talk', confidence: 'high' })
    expect(classify('Jak testujete API?')).toEqual({ kind: 'question', confidence: 'high' })
    expect(classify('Dobrý den, jak se máte? Jak funguje Redis?')).toEqual({ kind: 'question', confidence: 'high' })
    expect(classify('Děkuji za odpověď. Popište váš poslední projekt.')).toEqual({ kind: 'question', confidence: 'high' })
    expect(classify('Děkuju, a proč jste vybral tento přístup?').kind).toBe('follow_up')
  })

  it('detects Czech coding tasks, screen references and expand requests', () => {
    expect(classify('Proč jste zvolili PostgreSQL místo MongoDB')).toEqual({ kind: 'follow_up', confidence: 'high' })
    expect(classify('Napište funkci pro obrácení spojového seznamu').kind).toBe('coding_task')
    expect(classify('Podívejte se na kód na obrazovce').kind).toBe('screen_reference')
    expect(isExpandRequest('Můžete to prosím zopakovat a rozvést podrobněji?')).toBe(true)
  })
})

describe('Czech language detection and prompt rules', () => {
  it('detects Czech with and without diacritics while keeping English résumé as en', () => {
    expect(detectLang('Jaký je rozdíl mezi REST a gRPC?')).toBe('cs')
    expect(detectLang('Proc pouzivate Docker a jak funguje nasazeni?')).toBe('cs')
    expect(detectLang('Muzes vysvetlit dependency injection?')).toBe('cs')
    expect(detectLang('Co to je REST API?')).toBe('cs')
    expect(detectLang('What is /proc in Linux?')).toBe('en')
    expect(detectLang('Have you used KDE Plasma on Linux?')).toBe('en')
    expect(detectLang('Tell me about your résumé')).toBe('en')
    expect(detectLang('Розкажіть про досвід')).toBe('uk')
    expect(detectLang('Расскажите про опыт')).toBe('ru')
  })

  it('instructs natural spoken Czech, English IT terms, scannable bullets and localized CV marker', () => {
    const p = buildPrompt({
      question: 'Jaký je rozdíl mezi procesem a vláknem?',
      kind: 'points',
      profile,
      answerLang: 'auto',
      transcript: [],
      earlierQuestions: [],
      knowledge: []
    })
    const sys = p.messages[0].content
    expect(sys).toContain('Answer in Czech.')
    expect(sys).toContain('přirozená mluvená čeština')
    expect(sys).toContain('endpoint')
    expect(sys).toContain('dependency injection')
    expect(sys).toContain('pull request')
    expect(sys).toContain('[není v životopise]')
    expect(sys).toContain('3–5 ultra-scannable bullet points')
    expect(p.messages[1].content).toContain('[není v životopise]')
  })
})

describe('Full CV context injection and BM25 fallback', () => {
  it('passes an entire EN/RU CV when total size is within 20 000 chars even with zero lexical overlap', () => {
    const sections = [
      'EXPERIENCE\nSenior Backend Engineer at FinTechCorp (2022–2025). Built payment pipeline with FastAPI and Kafka.',
      ...Array.from({ length: 10 }, (_, i) => `PROJECT ${i}\nMaintained service ${i} handling billing workflows and monitoring.`),
      'EDUCATION & CERTS\nCharles University Prague, MSc Computer Science. Unique fact: LATENCY-CUT-42PCT.'
    ].join('\n\n')
    const chunks: Chunk[] = chunkText(sections).map((c, i) => ({
      id: `c${i}`,
      documentId: 'cv1',
      docName: 'cv_en.pdf',
      kind: 'cv',
      section: c.section,
      text: c.text
    }))
    expect(chunks.length).toBeGreaterThan(2)
    const idx = new Bm25Index(chunks)
    expect(idx.search('Řekněte mi o svém vzdělání a certifikátech', 5)).toHaveLength(0)

    const selected = selectKnowledge(chunks, 'Řekněte mi o svém vzdělání a certifikátech', idx)
    expect(selected).toHaveLength(1)
    expect(selected[0].text).toContain('FinTechCorp')
    expect(selected[0].text).toContain('LATENCY-CUT-42PCT')

    const built = buildPrompt({
      question: 'Řekněte mi o svém vzdělání a certifikátech',
      kind: 'say',
      profile,
      answerLang: 'auto',
      transcript: [],
      earlierQuestions: [],
      knowledge: selected
    })
    expect(built.stats.droppedChunks).toBe(0)
    expect(built.messages[1].content).toContain('LATENCY-CUT-42PCT')
  })

  it('falls back to BM25 when documents exceed 20 000 chars and keeps leading CV facts on cross-lingual misses', () => {
    const huge: Chunk[] = Array.from({ length: 40 }, (_, i) => ({
      id: `h${i}`,
      documentId: 'huge',
      docName: 'huge.pdf',
      kind: 'cv',
      section: `SEC ${i}`,
      text: `${i === 35 ? 'SPECIALTOKEN99 ' : ''}${'a'.repeat(600)}`
    }))
    expect(huge.reduce((n, c) => n + c.text.length, 0)).toBeGreaterThan(FULL_CONTEXT_MAX_CHARS)
    const idx = new Bm25Index(huge)

    const matched = selectKnowledge(huge, 'SPECIALTOKEN99', idx)
    expect(matched[0].id).toBe('h35')

    const crossLingual = selectKnowledge(huge, 'Řekněte mi něco o sobě', idx)
    expect(crossLingual).toHaveLength(4)
    expect(crossLingual[0].id).toBe('h0')
  })

  it('handles the exact 20 000 merged char boundary and keeps a normal CV alongside huge notes', () => {
    const exactChunks: Chunk[] = [
      { id: 'e1', documentId: 'ex', docName: 'exact.pdf', kind: 'cv', section: 'SEC', text: 'A'.repeat(10_000) },
      { id: 'e2', documentId: 'ex', docName: 'exact.pdf', kind: 'cv', section: 'SEC', text: 'B'.repeat(9_994) }
    ]
    const exactMerged = selectKnowledge(exactChunks, 'unmatched query')
    expect(exactMerged).toHaveLength(1)
    expect(exactMerged[0].text.length).toBe(FULL_CONTEXT_MAX_CHARS)
    const exactPrompt = buildPrompt({
      question: 'Řekněte mi o zkušenostech',
      kind: 'say',
      profile,
      answerLang: 'auto',
      transcript: [],
      earlierQuestions: [],
      knowledge: exactMerged
    })
    expect(exactPrompt.stats.droppedChunks).toBe(0)
    expect(exactPrompt.messages[1].content).toContain('B'.repeat(20))

    const overChunks: Chunk[] = [
      { id: 'o1', documentId: 'ov', docName: 'over.pdf', kind: 'cv', section: 'SEC', text: 'A'.repeat(10_000) },
      { id: 'o2', documentId: 'ov', docName: 'over.pdf', kind: 'cv', section: 'SEC', text: 'B'.repeat(9_995) }
    ]
    const overSelected = selectKnowledge(overChunks, 'unmatched query')
    expect(overSelected.length).toBeGreaterThanOrEqual(2)
    expect(overSelected[0].id).toBe('o1')

    const smallCv: Chunk[] = [
      { id: 'cv1', documentId: 'cv', docName: 'cv_en.pdf', kind: 'cv', section: 'EXP', text: `Built billing API. ${'x'.repeat(2_900)}` }
    ]
    const hugeNotes: Chunk[] = Array.from({ length: 50 }, (_, i) => ({
      id: `n${i}`,
      documentId: 'notes',
      docName: 'notes.md',
      kind: 'notes',
      section: `NOTE ${i}`,
      text: `${i === 40 ? 'RUNBOOK_ALPHA ' : ''}${'y'.repeat(600)}`
    }))
    const mixed = selectKnowledge([...smallCv, ...hugeNotes], 'Jaký je váš postup podle RUNBOOK_ALPHA?')
    expect(mixed[0].kind).toBe('cv')
    expect(mixed[0].text).toContain('Built billing API.')
    expect(mixed.some((c) => c.id === 'n40')).toBe(true)
    const mixedPrompt = buildPrompt({
      question: 'Jaký je váš postup podle RUNBOOK_ALPHA?',
      kind: 'say',
      profile,
      answerLang: 'auto',
      transcript: [],
      earlierQuestions: [],
      knowledge: mixed
    })
    expect(mixedPrompt.stats.droppedChunks).toBe(0)
    expect(mixedPrompt.messages[1].content).toContain('Built billing API.')
  })

  it('sends the full CV through SessionManager on a Czech question', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'copilot-cv-'))
    const db = new Db(join(dir, 'test.db'))
    try {
      db.upsertProfile(profile)
      db.addDocument(
        { id: 'd1', profileId: profile.id, name: 'resume_ru.pdf', kind: 'cv' },
        [
          { id: 'k1', section: 'ОПЫТ', text: 'Работал в AcmeBank с PostgreSQL и Kubernetes.' },
          { id: 'k2', section: 'ДОСТИЖЕНИЯ', text: 'Сократил время деплоя с 40 до 5 минут через GitHub Actions.' }
        ]
      )
      const calls: ChatRequest[] = []
      const adapter: ProviderAdapter = {
        listModels: async () => [],
        async *stream(req: ChatRequest): AsyncIterable<StreamChunk> {
          calls.push(req)
          yield { type: 'text', text: 'Pracoval jsem v AcmeBank.' }
        }
      }
      const settings: Settings = deepMerge(DEFAULT_SETTINGS, { autoAnswer: true, history: false, answerLang: 'auto' })
      const cfg: ProviderConfig = {
        id: 'p1',
        label: 'Local',
        preset: 'ollama',
        protocol: 'openai',
        baseUrl: 'http://127.0.0.1:11434/v1',
        hasKey: false,
        allowFallback: false,
        timeoutMs: 5000
      }
      const mgr = new SessionManager({
        settings: () => settings,
        db,
        profile: () => profile,
        resolve: () => ({ cfg, model: 'm', adapter, isLocal: true }),
        fallback: () => null,
        budget: new BudgetManager(settings.budget, {}, { now: Date.now, spentTodayBefore: () => 0 }),
        newId: () => Math.random().toString(36).slice(2),
        now: Date.now,
        emit: () => {},
        log: () => {}
      })
      mgr.start({ mode: 'practice' })
      mgr.askTyped('Popište své pracovní zkušenosti a úspěchy')
      await vi.waitFor(() => expect(calls.length).toBeGreaterThanOrEqual(1))
      const promptBody = calls[0].messages[1].content
      expect(promptBody).toContain('AcmeBank')
      expect(promptBody).toContain('GitHub Actions')
      expect(calls[0].messages[0].content).toContain('Answer in Czech.')
    } finally {
      db.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('Czech ASR, cloud STT and redaction', () => {
  it('normalizes language codes and filters Czech silence hallucinations', () => {
    expect(normalizeAsrLang('cs')).toBe('cs')
    expect(normalizeAsrLang('Czech')).toBe('cs')
    expect(normalizeAsrLang('Russian')).toBe('ru')
    expect(normalizeAsrLang('unknown')).toBeNull()
    expect(isHallucination('Titulky vytvořil Jan')).toBe(true)
    expect(isHallucination('Děkujeme za pozornost')).toBe(true)
    expect(isHallucination('Jak funguje Kubernetes?')).toBe(false)
  })

  it('sends explicit language=cs from WhisperSidecar', async () => {
    let seenForm: FormData | null = null
    const fetchMock = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      seenForm = init?.body as FormData
      return Response.json({ text: 'Ahoj světe', detected_language: 'czech', segments: [] })
    })
    const sc = new WhisperSidecar({ serverPath: 'whisper', modelPath: 'm.bin', threads: 4 }, fetchMock)
    const r = await sc.transcribe(new Int16Array(1600), 'cs', '')
    expect(seenForm!.get('language')).toBe('cs')
    expect(r.lang).toBe('cs')
    expect(r.text).toBe('Ahoj světe')
  })

  it('transcribeCloud builds /audio/transcriptions URL, passes cs, omits auto and falls back to json format', async () => {
    expect(transcriptionsUrl('https://api.groq.com/openai/v1/')).toBe('https://api.groq.com/openai/v1/audio/transcriptions')
    expect(transcriptionsUrl('https://api.groq.com/openai/v1/audio/transcriptions')).toBe('https://api.groq.com/openai/v1/audio/transcriptions')

    const seen: { url: string; auth: string | null; lang: FormDataEntryValue | null; fmt: FormDataEntryValue | null }[] = []
    const fetchMock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const form = init?.body as FormData
      const headers = new Headers(init?.headers)
      seen.push({ url: String(input), auth: headers.get('authorization'), lang: form.get('language'), fmt: form.get('response_format') })
      if (seen.length === 1) return new Response('verbose_json is not supported for response_format', { status: 400 })
      return Response.json({ text: 'Jak funguje cache?', language: 'czech' })
    })

    const res = await transcribeCloud(fetchMock, new Int16Array(1600), 'cs', {
      baseUrl: 'https://api.groq.com/openai/v1',
      model: 'whisper-large-v3-turbo',
      apiKey: 'gsk_1234567890abcdefghijklmnop'
    })
    expect(res.text).toBe('Jak funguje cache?')
    expect(res.lang).toBe('cs')
    expect(seen).toHaveLength(2)
    expect(seen[0]).toMatchObject({
      url: 'https://api.groq.com/openai/v1/audio/transcriptions',
      auth: 'Bearer gsk_1234567890abcdefghijklmnop',
      lang: 'cs',
      fmt: 'verbose_json'
    })
    expect(seen[1].fmt).toBe('json')

    await transcribeCloud(fetchMock, new Int16Array(1600), 'auto', {
      baseUrl: 'https://api.groq.com/openai/v1',
      model: 'whisper-large-v3-turbo',
      apiKey: 'gsk_1234567890abcdefghijklmnop'
    })
    expect(seen[2].lang).toBeNull()
  })

  it('AsrManager cloud mode skips partials, applies Silero gate and enforces cloudGate', async () => {
    const fetchMock = vi.fn(async () => Response.json({ text: 'Jak funguje thread?', language: 'cs', segments: [] }))
    const assets = { serverPath: () => null, hasModel: () => false, modelPath: () => '' }
    const ev = { segment: vi.fn(), status: vi.fn(), log: vi.fn(), notice: vi.fn() }
    const silero = { speechSeconds: vi.fn(async () => 0.1) }
    let allowed = true
    const mgr = new AsrManager(
      assets as never,
      fetchMock,
      {
        mode: 'cloud',
        backend: 'cpu',
        model: 'base',
        language: 'cs',
        vocabulary: [],
        threads: 4,
        cloudUrl: 'https://api.groq.com/openai/v1',
        cloudModel: 'whisper-large-v3-turbo'
      },
      ev,
      silero as never,
      {
        cloudGate: () => (allowed ? { ok: true, apiKey: 'gsk_abcdefghijklmnopqrstuvwxyz' } : { ok: false, error: 'blocked' }),
        hasCloudKey: () => true
      }
    )

    mgr.push({ sessionId: 's', utteranceId: 'p1', source: 'remote', pcm: new Int16Array(1600), startMs: 0, endMs: 100, final: false })
    await mgr.settled(['remote'])
    expect(fetchMock).not.toHaveBeenCalled()

    mgr.push({ sessionId: 's', utteranceId: 'f0', source: 'remote', pcm: new Int16Array(1600), startMs: 0, endMs: 100, final: true })
    await mgr.settled(['remote'])
    expect(fetchMock).not.toHaveBeenCalled()

    silero.speechSeconds.mockResolvedValue(1)
    mgr.push({ sessionId: 's', utteranceId: 'f1', source: 'remote', pcm: new Int16Array(1600), startMs: 200, endMs: 1200, final: true })
    await mgr.settled(['remote'])
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(ev.segment).toHaveBeenCalledWith(expect.objectContaining({ segmentId: 'f1', text: 'Jak funguje thread?', lang: 'cs', isFinal: true }))

    allowed = false
    mgr.push({ sessionId: 's', utteranceId: 'f2', source: 'remote', pcm: new Int16Array(1600), startMs: 2000, endMs: 3000, final: true })
    await mgr.settled(['remote'])
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(mgr.status.running).toBe(false)
    expect(mgr.status.error).toBe('blocked')
    allowed = true
    mgr.refreshStatus()
    expect(mgr.status.running).toBe(true)
    expect(mgr.status.error).toBeNull()
  })

  it('aborts an in-flight cloud request immediately on stop without logging an error', async () => {
    let aborted = false
    const fetchMock = vi.fn(
      (_input: string | URL | Request, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            aborted = true
            reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))
          })
        })
    )
    const assets = { serverPath: () => null, hasModel: () => false, modelPath: () => '' }
    const ev = { segment: vi.fn(), status: vi.fn(), log: vi.fn(), notice: vi.fn() }
    const mgr = new AsrManager(
      assets as never,
      fetchMock,
      {
        mode: 'cloud',
        backend: 'cpu',
        model: 'base',
        language: 'cs',
        vocabulary: [],
        threads: 4,
        cloudUrl: 'https://api.groq.com/openai/v1',
        cloudModel: 'whisper-large-v3-turbo'
      },
      ev,
      undefined,
      { cloudGate: () => ({ ok: true, apiKey: 'gsk_abcdefghijklmnopqrstuvwxyz' }), hasCloudKey: () => true }
    )
    mgr.push({ sessionId: 's', utteranceId: 'f1', source: 'remote', pcm: new Int16Array(1600), startMs: 0, endMs: 1000, final: true })
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    mgr.stop()
    await mgr.settled(['remote'])
    expect(aborted).toBe(true)
    expect(ev.log).not.toHaveBeenCalledWith('asr_error', expect.anything())
    expect(mgr.status.error).toBeNull()
  })

  it('reports cloud timeout as timeout instead of cancelled and restarts local sidecar on cloud to local switch', async () => {
    vi.useFakeTimers()
    try {
      const fetchMock = vi.fn(
        (_input: string | URL | Request, init?: RequestInit) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })))
          })
      )
      const assets = { serverPath: () => null, hasModel: () => false, modelPath: () => '' }
      const ev = { segment: vi.fn(), status: vi.fn(), log: vi.fn(), notice: vi.fn() }
      const mgr = new AsrManager(
        assets as never,
        fetchMock,
        {
          mode: 'cloud',
          backend: 'cpu',
          model: 'base',
          language: 'cs',
          vocabulary: [],
          threads: 4,
          cloudUrl: 'https://api.groq.com/openai/v1',
          cloudModel: 'whisper-large-v3-turbo'
        },
        ev,
        undefined,
        { inUse: () => true, cloudGate: () => ({ ok: true, apiKey: 'gsk_abcdefghijklmnopqrstuvwxyz' }), hasCloudKey: () => true }
      )
      mgr.push({ sessionId: 's', utteranceId: 'f1', source: 'remote', pcm: new Int16Array(1600), startMs: 0, endMs: 1000, final: true })
      await vi.advanceTimersByTimeAsync(31_000)
      expect(mgr.status.error).toBe('The provider did not respond in time')
      expect(mgr.status.running).toBe(false)
      const ensureSpy = vi.spyOn(mgr, 'ensure')
      mgr.setConfig({
        mode: 'local',
        backend: 'cpu',
        model: 'small',
        language: 'cs',
        vocabulary: [],
        threads: 4,
        cloudUrl: 'https://api.groq.com/openai/v1',
        cloudModel: 'whisper-large-v3-turbo'
      })
      expect(ensureSpy).toHaveBeenCalledTimes(1)
    } finally {
      vi.useRealTimers()
    }
  })

  it('redacts Groq API keys', () => {
    const out = redact('error for gsk_ABCDEFGHIJKLMNOPQRSTUVWXYZ123456')
    expect(out).not.toContain('ABCDEFGHIJKLMNOPQRSTUVWXYZ')
    expect(out).toContain('[secret]')
  })
})

describe('VAD patient mode', () => {
  it('supports reliable (35), fast (20) and patient (55) hangover frames', async () => {
    ;(globalThis as { window?: unknown }).window = { km: { platform: 'win32' } }
    const mod = await import('../src/renderer/lib/audio')
    expect(mod.vadConfig('reliable').hangoverFrames).toBe(35)
    expect(mod.vadConfig('fast').hangoverFrames).toBe(20)
    expect(mod.vadConfig('patient').hangoverFrames).toBe(55)
    const vad = new mod.Vad(
      () => {},
      () => {},
      mod.vadConfig('patient')
    )
    expect(vad.isActive).toBe(false)
    const tone = Float32Array.from({ length: 320 }, (_, i) => 0.2 * Math.sin(i * 0.05))
    for (let i = 0; i < 5; i++) vad.push(tone, i * 20)
    expect(vad.isActive).toBe(true)
    vad.flush()
    expect(vad.isActive).toBe(false)
  })
})
