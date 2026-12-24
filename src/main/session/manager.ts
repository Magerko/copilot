import { locale, t, tk, tMsg } from '@shared/i18n'
import type {
  AnswerEvent,
  AnswerKind,
  AppSnapshot,
  ChatImage,
  ComponentStatus,
  ModelRole,
  Profile,
  ProviderConfig,
  QuestionEvent,
  ScreenTask,
  SessionStartOptions,
  Settings,
  Source,
  StatusMsg,
  ThinkingMode,
  TranscriptSegment
} from '@shared/types'
import type { BudgetManager } from '../budget/budget'
import { buildPrompt } from '../context/prompt'
import { Bm25Index, type Chunk } from '../context/retrieval'
import type { ProviderAdapter } from '../providers/adapter'
import { appError, ProviderError, toAppError } from '../providers/errors'
import { runStream } from '../providers/runner'
import type { Db } from '../storage/db'
import { AnswerBoard } from './board'
import { DEFAULT_COORDINATOR, QuestionCoordinator, type Decision, type Joins } from './coordinator'
import type { SpeechWait } from './settle'

export interface ResolvedTarget {
  cfg: ProviderConfig
  model: string
  adapter: ProviderAdapter
  isLocal: boolean
  thinking?: ThinkingMode
}

export interface SessionDeps {
  settings(): Settings
  db: Db
  profile(): Profile
  resolve(role: ModelRole): ResolvedTarget | null
  fallback(role: ModelRole, excludeProviderId: string): ResolvedTarget | null
  budget: BudgetManager
  newId(): string
  now(): number
  emit(): void
  log(kind: string, data: unknown): void
  outcome?(providerId: string, model: string, ok: boolean): void
  /** Lets the phrase being spoken right now reach a pause and be transcribed; the wait is bounded. */
  settleSpeech?(sources: Source[]): SpeechWait
}

interface Inflight {
  ctrl: AbortController
  questionId: string
  revision: number
  kind: AnswerKind
  /** Without a single character by this time the stream counts as stuck. */
  stuckAt: number
  /** I free the budget slot now: abort() settles asynchronously, and a replacement request starts in the same tick. */
  release: () => void
}

// Long enough to read a short answer out loud; a new question heard sooner waits for the answer key.
const READ_HOLD_MS = 20_000
// Faster than the 30 s of a provider timeout, yet longer than a working model takes; a local one may have to be loaded first.
const STUCK_MS = 10_000
const STUCK_LOCAL_MS = 20_000
// With auto-answer each phrase that joins a question starts its answer over; after a few the rest waits for that answer.
const MAX_REVISIONS = 4
// A phrase lasts 20 s at most; past this its final has been lost.
const PHRASE_LIMIT_MS = 35_000

export function msgStatus(state: ComponentStatus['state'], k: string, v?: Record<string, string | number>): ComponentStatus {
  return { state, label: tMsg(k, v), msg: { k, v } }
}

const off = (): ComponentStatus => msgStatus('off', tk('выкл.'))

export function emptySnapshot(): AppSnapshot {
  return {
    sessionId: null,
    state: 'idle',
    listening: false,
    activeQuestion: null,
    candidates: [],
    waiting: [],
    answers: {},
    recentQuestions: [],
    partial: {},
    segments: [],
    status: {
      mic: off(),
      system: off(),
      asr: off(),
      llm: off(),
      vision: off(),
      overlay: off(),
      protection: off(),
      network: { state: 'ok', label: t('онлайн') }
    },
    cost: { usd: 0, unknownPriced: 0, requests: 0 },
    budgetBlocked: null,
    levels: { user: 0, remote: 0 },
    answerPending: false,
    notice: null
  }
}

export class SessionManager {
  readonly snap: AppSnapshot = emptySnapshot()
  private coord: QuestionCoordinator | null = null
  private board = new AnswerBoard()
  private inflight = new Map<string, Inflight>()
  private finals: TranscriptSegment[] = []
  private index: Bm25Index | null = null
  private startedAt = 0
  private persist = true
  private answerUserSource = false
  /** The answer-now press that is waiting for its phrase; a later action of the user replaces it. */
  private press: SpeechWait | null = null
  private requestedId: string | null = null
  private answeredAt = 0
  private pausedAt = 0
  private said: string | null = null
  private warning: StatusMsg | null = null
  private warningText: string | null = null
  private auto = false
  private heldTimer: ReturnType<typeof setTimeout> | undefined
  /** Phrases being spoken now, known from their partials. */
  private phrases: Partial<Record<Source, { id: string; startMs: number; text: string }>> = {}

  private stopListeners: (() => void)[] = []

  constructor(private d: SessionDeps) {}

  /** stop() is the only way a session ends (panic and start() go through it), so leftovers of a session are released from here. */
  onStop(cb: () => void): void {
    this.stopListeners.push(cb)
  }

  get active(): boolean {
    return this.snap.sessionId !== null
  }

  sessionClockMs(): number {
    return this.startedAt ? this.d.now() - this.startedAt : 0
  }

  start(opts: SessionStartOptions): string {
    if (this.snap.sessionId) this.stop()
    const id = this.d.newId()
    const s = this.d.settings()
    this.persist = s.history && s.consent.history
    this.startedAt = this.d.now()
    this.answerUserSource = opts.mode === 'practice'
    this.phrases = {}
    this.coord = new QuestionCoordinator(id, { ...DEFAULT_COORDINATOR, answerUserSource: this.answerUserSource }, this.d.newId)
    this.board.setActive(null)
    this.finals = []
    this.reloadKnowledge()
    this.d.budget.resetSession()
    if (this.persist) {
      const title = `${new Date(this.startedAt).toLocaleString(locale())} · ${this.d.profile().name}`
      this.d.db.startSession(id, this.d.profile().id, opts.mode, title)
    }
    Object.assign(this.snap, {
      sessionId: id,
      state: 'listening',
      listening: true,
      activeQuestion: null,
      candidates: [],
      waiting: [],
      answers: {},
      recentQuestions: [],
      partial: {},
      segments: [],
      budgetBlocked: null,
      notice: null
    })
    this.syncCost()
    this.d.emit()
    return id
  }

  /** Continue a prior session: start fresh, then preload its transcript so the conversation keeps its context. */
  continuePrevious(prior: TranscriptSegment[], mode: 'practice' | 'live' | 'meeting'): string {
    const id = this.start({ mode })
    const recent = prior.slice(-300)
    if (recent.length) {
      // The old timestamps are on the old session's clock; I rebase them to just-before-now so they fall in the context window.
      const shift = -1000 - recent[recent.length - 1].endMs
      this.finals = recent.map((f) => ({ ...f, sessionId: id, startMs: f.startMs + shift, endMs: f.endMs + shift }))
      this.snap.segments = this.finals.slice(-40)
    }
    this.snap.notice = t('Продолжена прошлая сессия — контекст восстановлен.')
    this.d.emit()
    return id
  }

  stop(): void {
    if (!this.snap.sessionId) return
    this.cancelPress()
    this.cancelAll()
    if (this.persist) this.d.db.endSession(this.snap.sessionId)
    Object.assign(this.snap, { sessionId: null, state: 'stopped', listening: false, partial: {}, candidates: [], waiting: [] })
    // Capture statuses come from the renderer only while it captures; after stop nothing else would reset them, so I do it here.
    this.snap.status.mic = off()
    this.snap.status.system = off()
    this.snap.levels = { user: 0, remote: 0 }
    this.coord = null
    this.startedAt = 0
    this.syncHeld()
    for (const cb of this.stopListeners) cb()
    this.d.emit()
  }

  pause(): void {
    if (!this.active) return
    this.cancelPress()
    if (this.snap.listening) this.pausedAt = this.d.now()
    this.snap.listening = false
    this.snap.state = 'paused'
    this.snap.partial = {}
    this.phrases = {}
    this.syncHeld()
    this.d.emit()
  }

  resume(): void {
    if (!this.active) return
    // The reading time stands still on pause, so a waiting question does not jump in the moment the user is back.
    if (!this.snap.listening) this.answeredAt += this.d.now() - Math.max(this.pausedAt, this.answeredAt)
    this.snap.listening = true
    this.snap.state = this.snap.activeQuestion ? 'answer_ready' : 'listening'
    this.syncHeld()
    this.d.emit()
  }

  settingsChanged(): void {
    const { autoAnswer } = this.d.settings()
    // What was held until the key was pressed gets its reading time from here, not from an answer given long ago.
    if (autoAnswer && !this.auto) this.answeredAt = this.d.now()
    this.auto = autoAnswer
    this.syncHeld()
  }

  /** Emergency stop: I end every stream and request now. */
  panic(): void {
    this.cancelAll()
    this.stop()
  }

  reloadKnowledge(): void {
    const chunks = this.d.db.chunksForProfile(this.d.profile().id)
    this.index = chunks.length ? new Bm25Index(chunks) : null
  }

  /** After a language switch: statuses that were built from a key get their text again. */
  retranslateStatuses(): void {
    for (const st of Object.values(this.snap.status)) if (st.msg) st.label = tMsg(st.msg.k, st.msg.v)
    this.showNotice(this.ordinaryNotice())
    this.d.emit()
  }

  setStatus(key: keyof AppSnapshot['status'], st: ComponentStatus): void {
    this.snap.status[key] = st
    this.d.emit()
  }

  setLevel(source: Source, rms: number): void {
    this.snap.levels[source] = rms
  }

  notice(text: string | null): void {
    this.showNotice(text)
    this.d.emit()
  }

  /** Stays on screen, after whatever ordinary notices come and go, until it is taken back. */
  warn(msg: StatusMsg | null): void {
    const ordinary = this.ordinaryNotice()
    this.warning = msg
    this.showNotice(ordinary)
    this.d.emit()
  }

  private ordinaryNotice(): string | null {
    const cur = this.snap.notice
    return this.warningText && cur?.endsWith(this.warningText) ? cur.slice(0, -this.warningText.length).trimEnd() || null : cur
  }

  private showNotice(ordinary: string | null): void {
    this.warningText = this.warning && tMsg(this.warning.k, this.warning.v)
    this.snap.notice = [ordinary, this.warningText].filter(Boolean).join(' ') || null
  }

  onSegment(seg: TranscriptSegment): void {
    if (!this.coord || !this.snap.listening || seg.sessionId !== this.snap.sessionId) return
    if (!seg.isFinal) {
      // In a call my own speech is not answered, so I don't surface its partial as the overlay's live question.
      if (seg.source === 'user' && !this.answerUserSource) return
      this.snap.partial = { ...this.snap.partial, [seg.source]: seg.text }
      // A clipped partial starts later than its phrase.
      const known = this.phrases[seg.source]
      this.phrases[seg.source] = { id: seg.segmentId, startMs: known?.id === seg.segmentId ? known.startMs : seg.startMs, text: seg.text }
      this.syncHeld()
      if (this.snap.state === 'listening' || this.snap.state === 'answer_ready') this.snap.state = 'partial_transcript'
      this.d.emit()
      return
    }
    this.snap.partial = { ...this.snap.partial, [seg.source]: undefined }
    delete this.phrases[seg.source]
    if (!seg.text.trim()) {
      this.syncHeld()
      this.d.emit()
      return
    }
    this.finals.push(seg)
    const cutoff = seg.endMs - 30 * 60_000
    while (this.finals.length && this.finals[0].endMs < cutoff) this.finals.shift()
    this.snap.segments = this.finals.slice(-40)
    if (this.persist) this.d.db.addSegment(seg)
    this.handle(this.coord.onUtterance({ source: seg.source, text: seg.text, startMs: seg.startMs, endMs: seg.endMs }, this.reading(), this.joins()), 'auto')
  }

  /** Without auto-answer only the user switches questions; with it, a fresh answer gets time to be read first. */
  private reading(): boolean {
    const shown = this.board.answers.say ?? this.board.answers.screen
    if (!this.d.settings().autoAnswer) return !!shown && (!!shown.text || shown.status === 'streaming')
    // Those that wait already come first, so a new one does not drop them by opening at once.
    if (this.coord?.waiting) return true
    return !!shown?.text && shown.status === 'done' && this.d.now() - this.answeredAt < READ_HOLD_MS
  }

  /** An answer the user has asked for is not started over by every phrase that follows, and one that failed by none at all. */
  private joins(): Joins {
    const shown = this.board.answers.say ?? this.board.answers.screen
    if (!shown) return 'any'
    if (shown.status === 'error' || shown.status === 'blocked') return 'none'
    return this.d.settings().autoAnswer && (this.coord?.active?.revision ?? 0) < MAX_REVISIONS ? 'any' : 'tail'
  }

  /** I set the timer anew after anything that may change whether, when and which waiting question gets answered by itself. */
  private syncHeld(): void {
    clearTimeout(this.heldTimer)
    const waiting = this.coord?.waiting
    if (!waiting || !this.snap.listening || this.press || !this.d.settings().autoAnswer) return
    const shown = this.board.answers.say ?? this.board.answers.screen
    if (shown?.status === 'streaming' || [...this.inflight.values()].some((f) => f.kind !== 'points')) return
    const now = this.d.now()
    let at = shown ? this.answeredAt + READ_HOLD_MS : now
    for (const [source, p] of Object.entries(this.phrases) as [Source, { startMs: number; text: string }][]) {
      if (this.coord!.mayContinueWaiting(source, p.startMs, p.text)) at = Math.max(at, this.startedAt + p.startMs + PHRASE_LIMIT_MS)
    }
    this.heldTimer = setTimeout(() => this.answerWaiting(), Math.max(0, at - now))
  }

  private answerWaiting(): void {
    const waiting = this.coord?.waiting
    if (waiting && this.d.settings().autoAnswer) this.handle(this.coord!.confirmCandidate(waiting.questionId, 'auto'), 'auto')
  }

  answerNow(kind: AnswerKind = 'say', trigger: 'manual' | 'hotkey' = 'manual'): void {
    if (!this.coord) return
    if (kind === 'deep' && this.coord.active) {
      this.generate(this.coord.active, ['deep'])
      return
    }
    // While paused nothing is captured, so there is no phrase to wait for.
    if (!this.d.settleSpeech || !this.snap.listening) {
      this.answerHeard(trigger)
      return
    }
    if (this.press) {
      this.press.hurry()
      return
    }
    const before = this.activeKey()
    // The transcript on screen is ahead of the coordinator, which only gets finished phrases.
    const press = this.d.settleSpeech(this.answerUserSource ? ['remote', 'user'] : ['remote'])
    this.setPress(press)
    const proceed = (cut: boolean) => {
      if (this.press !== press) return
      this.setPress(null)
      this.answerHeard(trigger, before, cut)
    }
    press.done.then(proceed, () => proceed(false))
  }

  private setPress(press: SpeechWait | null): void {
    this.press = press
    this.snap.answerPending = press !== null
    this.syncHeld()
    this.d.emit()
  }

  /** A later action of the user replaces the press that still waits. */
  private cancelPress(): void {
    if (!this.press) return
    this.press.cancel()
    this.setPress(null)
  }

  private answerHeard(trigger: 'manual' | 'hotkey', before = this.activeKey(), cut = false): void {
    if (!this.coord) return
    const dec = this.coord.manual(trigger)
    this.coord.phraseCut(cut)
    const say = this.board.answers.say?.status
    // Auto-answer may have taken the very phrase this press waited for.
    if (dec.type === 'reanswer' && before !== this.activeKey() && (say === 'streaming' || say === 'done')) {
      this.requestedId = dec.question.questionId
      return
    }
    this.handle(dec, 'manual')
  }

  private activeKey(): string | null {
    const a = this.coord?.active
    return a ? `${a.questionId}#${a.revision}` : null
  }

  askTyped(text: string): void {
    this.cancelPress()
    if (!this.coord) this.start({ mode: 'practice' })
    this.handle(this.coord!.manual('typed', text), 'manual')
  }

  confirmCandidate(id: string): void {
    this.cancelPress()
    if (this.coord) this.handle(this.coord.confirmCandidate(id), 'manual')
  }

  dismissCandidate(id: string): void {
    this.coord?.dismissCandidate(id)
    this.syncQuestions()
    this.d.emit()
  }

  editQuestion(text: string): void {
    this.cancelPress()
    if (this.coord) this.handle(this.coord.edit(text), 'manual')
  }

  nextQuestion(): void {
    if (!this.coord) return
    this.cancelPress()
    this.cancelAll()
    this.coord.clear()
    this.board.setActive(null)
    this.snap.state = 'listening'
    this.syncQuestions()
    this.d.emit()
  }

  approveBudget(): void {
    this.d.budget.approveOverride()
    this.snap.budgetBlocked = null
    this.d.emit()
  }

  async screen(image: ChatImage | null, ocrText: string | null, task: ScreenTask, withCode: boolean, codeLang: string): Promise<void> {
    this.cancelPress()
    if (!this.coord) this.start({ mode: 'practice' })
    const labels: Record<ScreenTask, string> = { explain: t('Объясни условие'), approach: t('Предложи подход'), review: t('Разбери код') }
    const decision = this.coord!.manual('manual', t('[Экран] {v}', { v: labels[task] }))
    if (decision.type !== 'new') return
    this.applyQuestion(decision.question)
    this.syncQuestions()
    this.generate(decision.question, ['screen'], { image, ocrText, task, withCode, codeLang })
  }

  private handle(dec: Decision, via: 'auto' | 'manual'): void {
    const s = this.d.settings()
    switch (dec.type) {
      case 'new':
      case 'revise': {
        this.applyQuestion(dec.question)
        if (via === 'manual') this.requestedId = dec.question.questionId
        // A question the user asked to answer is answered once more when the tail of its phrase arrives, even with auto-answer off.
        const tail = dec.type === 'revise' && !!dec.tail && dec.question.questionId === this.requestedId
        if (tail) this.requestedId = null
        const auto = via === 'manual' || s.autoAnswer || tail
        if (auto) this.generate(dec.question, ['say', 'points'])
        else this.snap.state = 'question_confirmed'
        break
      }
      case 'reanswer':
        this.requestedId = dec.question.questionId
        this.generate(dec.question, ['say', 'points'])
        break
      case 'expand':
        this.generate(dec.question, ['deep'])
        break
      case 'candidate':
        if (!dec.candidate.held) this.snap.state = 'question_candidate'
        else if (this.snap.state === 'partial_transcript') this.snap.state = 'answer_ready'
        break
      case 'duplicate':
        this.d.log('duplicate_suppressed', { of: dec.of })
        break
      case 'ignore':
        if (via === 'manual') this.ownNotice(dec.reason === 'nothing_to_answer' ? t('Пока нечего отвечать — вопрос не распознан') : null)
        if (this.snap.state === 'partial_transcript') this.snap.state = this.snap.activeQuestion ? 'answer_ready' : 'listening'
        break
    }
    this.syncQuestions()
    this.d.emit()
  }

  /** A notice of somebody else's is neither replaced nor cleared: mine goes before it and leaves alone. */
  private ownNotice(text: string | null): void {
    const cur = this.ordinaryNotice()
    const others = this.said && cur?.startsWith(this.said) ? cur.slice(this.said.length).trimStart() : cur
    this.said = text
    this.showNotice([text, others].filter(Boolean).join(' ') || null)
  }

  private applyQuestion(q: QuestionEvent): void {
    this.drop((f) => f.questionId !== q.questionId || f.revision !== q.revision)
    this.board.setActive(q.questionId, q.revision)
    if (q.supersedes) this.snap.state = 'superseded'
    if (this.persist) this.d.db.upsertQuestion(q)
  }

  private syncQuestions(): void {
    const c = this.coord
    const a = c?.active ?? null
    this.snap.activeQuestion = a ? { questionId: a.questionId, revision: a.revision, text: a.text, source: a.source, kind: a.kind, trigger: a.trigger } : null
    this.snap.candidates = c?.candidates ?? []
    this.snap.waiting = c?.waitingIds ?? []
    this.snap.recentQuestions = (c?.questions ?? [])
      .filter((q) => q.questionId !== a?.questionId)
      .slice(-6)
      .reverse()
      .map((q) => ({ questionId: q.questionId, text: q.text }))
    this.snap.answers = this.board.answers
    this.syncHeld()
  }

  private syncCost(): void {
    this.snap.cost = this.d.budget.snapshot()
  }

  private cancelAll(): void {
    this.drop(() => true)
  }

  private drop(which: (f: Inflight) => boolean): void {
    for (const [id, f] of this.inflight) {
      if (!which(f)) continue
      f.ctrl.abort()
      f.release()
      this.inflight.delete(id)
    }
  }

  /** Say-it first; I start points once say has its first token, so the long answer never delays the short one. */
  private generate(
    q: QuestionEvent,
    kinds: AnswerKind[],
    screen?: { image: ChatImage | null; ocrText: string | null; task: ScreenTask; withCode: boolean; codeLang: string }
  ): void {
    const [first, ...rest] = kinds
    // Pressed again while it is being written: a second request would only take the slot and the text from the first.
    if (this.board.answers[first]?.status === 'streaming' && !this.stuck(first)) return
    // What is left of the previous answer must not take a slot from the new one.
    this.drop((f) => kinds.includes(f.kind))
    this.snap.state = 'generating'
    void this.request(q, first, screen, () => {
      for (const k of rest) void this.request(q, k)
    })
  }

  private stuck(kind: AnswerKind): boolean {
    const now = this.d.now()
    return !this.board.answers[kind]?.text && [...this.inflight.values()].some((f) => f.kind === kind && now >= f.stuckAt)
  }

  private async request(
    q: QuestionEvent,
    kind: AnswerKind,
    screen?: { image: ChatImage | null; ocrText: string | null; task: ScreenTask; withCode: boolean; codeLang: string },
    onFirstToken?: () => void
  ): Promise<void> {
    const role: ModelRole = kind === 'deep' ? 'deep_answer' : kind === 'screen' && screen?.image ? 'vision' : 'quick_answer'
    const initial = this.d.resolve(role) ?? (role === 'deep_answer' ? this.d.resolve('quick_answer') : null)
    const answerId = this.d.newId()
    const base: AnswerEvent = {
      sessionId: q.sessionId,
      questionId: q.questionId,
      revision: q.revision,
      answerId,
      kind,
      provider: initial?.cfg.id ?? '',
      model: initial?.model ?? '',
      promptPreset: '',
      text: '',
      status: 'streaming',
      firstTokenMs: null,
      latencyMs: null,
      usage: null,
      usageCostUsd: null,
      error: null
    }
    this.board.claim(kind, answerId)
    const publish = (ev: AnswerEvent) => {
      if (this.board.apply(ev)) {
        this.snap.answers = this.board.answers
        this.d.emit()
      }
    }

    if (!initial) {
      this.finish(
        {
          ...base,
          status: 'error',
          error: appError(
            'unsupported',
            role === 'vision' ? t('Модель для изображений не выбрана') : t('Не выбрана модель для ответов — откройте «Провайдеры»')
          )
        },
        publish
      )
      onFirstToken?.()
      return
    }

    const profile = this.d.profile()
    const s = this.d.settings()
    if (!initial.isLocal && s.offline) {
      this.finish({ ...base, status: 'blocked', error: appError('offline_blocked', t('Офлайн-режим: эта модель работает в облаке')) }, publish)
      onFirstToken?.()
      return
    }
    if (!initial.isLocal && !s.consent.cloud) {
      // The heading of 'unsupported' would blame the model.
      const error = { ...appError('unsupported', t('включите её в «Приватность» или выберите локальную модель')), message: t('Отправка в облако не разрешена') }
      this.finish({ ...base, status: 'blocked', error }, publish)
      onFirstToken?.()
      return
    }
    const windowStart = q.endMs - s.contextWindowMin * 60_000
    const knowledge: Chunk[] = this.index ? this.index.search(q.text, 8).map((r) => r.chunk) : []
    const prompt = buildPrompt({
      question: q.text,
      kind,
      profile,
      answerLang: s.answerLang,
      transcript: this.finals.filter((f) => f.endMs >= windowStart && f.endMs <= q.endMs + 1000),
      earlierQuestions: (this.coord?.questions ?? [])
        .filter((h) => h.questionId !== q.questionId)
        .slice(-8)
        .map((h) => h.text),
      knowledge,
      screen: screen
        ? { task: screen.task, withCode: screen.withCode, codeLang: screen.codeLang, ocrText: screen.ocrText ?? undefined, image: screen.image ?? undefined }
        : undefined
    })
    base.promptPreset = prompt.preset

    let target: ResolvedTarget = initial
    let fellBack = false
    while (true) {
      const gate = this.d.budget.canStart(target.isLocal)
      if (!gate.ok) {
        const money = gate.reason !== 'rate' && gate.reason !== 'concurrency'
        if (money) this.snap.budgetBlocked = gate.reason
        this.finish(
          {
            ...base,
            provider: target.cfg.id,
            model: target.model,
            status: 'blocked',
            error: appError(money ? 'budget_blocked' : 'rate_limit', money ? gate.reason : t('Лимит запросов приложения — подождите или увеличьте лимит'))
          },
          publish
        )
        onFirstToken?.()
        return
      }
      const ctrl = new AbortController()
      const slot = target
      let held = true
      const release = (usage: { inputTokens: number; outputTokens: number } | null): number | null => {
        if (!held) return null
        held = false
        return this.d.budget.end(slot.cfg.id, slot.model, slot.isLocal, usage)
      }
      this.d.budget.begin()
      const stuckAt = this.d.now() + (target.isLocal ? STUCK_LOCAL_MS : STUCK_MS)
      this.inflight.set(answerId, { ctrl, questionId: q.questionId, revision: q.revision, kind, stuckAt, release: () => void release(null) })
      this.syncHeld()
      let text = ''
      let ev: AnswerEvent = { ...base, provider: target.cfg.id, model: target.model }
      publish(ev)
      try {
        const res = await runStream(
          target.adapter,
          { model: target.model, messages: prompt.messages, maxTokens: prompt.maxTokens, temperature: prompt.temperature, thinking: target.thinking },
          ctrl.signal,
          {
            onFirstToken: (ms) => {
              ev = { ...ev, firstTokenMs: ms }
              onFirstToken?.()
              onFirstToken = undefined
            },
            onText: (delta) => {
              text += delta
              ev = { ...ev, text }
              publish(ev)
            }
          },
          { timeoutMs: target.cfg.timeoutMs }
        )
        const cost = release(res.usage)
        ev = { ...ev, text: res.text, status: 'done', latencyMs: res.latencyMs, firstTokenMs: res.firstTokenMs, usage: res.usage, usageCostUsd: cost }
        this.d.db.addUsage(this.d.newId(), this.persist ? q.sessionId : null, target.cfg.id, target.model, res.usage.inputTokens, res.usage.outputTokens, cost)
        this.d.outcome?.(target.cfg.id, target.model, !!res.text.trim())
        if (!res.text.trim()) {
          // It has been paid for, but a silent «done» with nothing to read looks like a hang.
          const error = { ...appError('unknown', t('лимит мог уйти на размышления — повторите или выберите другую модель')), message: t('Модель вернула пустой ответ') }
          this.d.log('answer_empty', { provider: target.cfg.id, model: target.model, kind, usage: res.usage })
          this.finish({ ...ev, status: 'error', error }, publish)
          onFirstToken?.()
          return
        }
        this.finish(ev, publish)
        if (kind === 'say' || kind === 'screen') this.coord?.markAnswered(q.questionId, q.revision)
        return
      } catch (e) {
        release(null)
        const err = e instanceof ProviderError ? e.appError : toAppError(e)
        if (err.code === 'cancelled') {
          this.finish({ ...ev, text, status: this.board.isActive(q.questionId, q.revision) ? 'cancelled' : 'stale', error: err }, publish)
          return
        }
        const candidate = !fellBack && !text && ['timeout', 'server', 'rate_limit', 'network'].includes(err.code) ? this.d.fallback(role, target.cfg.id) : null
        // I apply the cloud consent gate to the fallback too: a local failure must not leak CV and transcript to the cloud.
        const now = this.d.settings()
        const fb = candidate && (candidate.isLocal || (now.consent.cloud && !now.offline)) ? candidate : null
        this.d.outcome?.(target.cfg.id, target.model, false)
        this.d.log('answer_error', { provider: target.cfg.id, model: target.model, code: err.code, status: err.status, detail: err.detail })
        if (fb) {
          this.notice(
            t('{label}: {message}. Переключено на {label2} — вы разрешили его как запасной.', {
              label: target.cfg.label,
              message: err.message,
              label2: fb.cfg.label
            })
          )
          target = fb
          fellBack = true
          continue
        }
        this.finish({ ...ev, text, status: 'error', error: err }, publish)
        onFirstToken?.()
        return
      } finally {
        this.inflight.delete(answerId)
        this.syncHeld()
        this.syncCost()
      }
    }
  }

  private finish(ev: AnswerEvent, publish: (ev: AnswerEvent) => void): void {
    publish(ev)
    // A failure takes the reading time as well: without it a waiting question would go to a broken provider at once.
    if (ev.kind !== 'points' && this.board.isActive(ev.questionId, ev.revision)) this.answeredAt = this.d.now()
    if (this.persist && ev.status !== 'stale') this.d.db.upsertAnswer(ev)
    this.inflight.delete(ev.answerId)
    // The last events of a stopped session still arrive, also after the next one has started.
    if (
      this.snap.sessionId === ev.sessionId &&
      this.board.isActive(ev.questionId, ev.revision) &&
      ![...this.inflight.values()].some((f) => f.questionId === ev.questionId)
    ) {
      // On pause nothing is captured, and the end of an answer does not change that.
      this.snap.state = !this.snap.listening ? 'paused' : ev.status === 'error' || ev.status === 'blocked' ? 'error' : 'answer_ready'
    }
    this.d.emit()
  }
}
