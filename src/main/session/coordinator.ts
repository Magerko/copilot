import type { Candidate, QuestionEvent, QuestionTrigger, Source, UtteranceKind } from '@shared/types'
import { classify, isExpandRequest, similarity, startsQuestion } from './detector'

export interface Utterance {
  source: Source
  text: string
  startMs: number
  endMs: number
}

export type Decision =
  | { type: 'ignore'; reason: string }
  | { type: 'candidate'; candidate: Candidate }
  | { type: 'new'; question: QuestionEvent; superseded: QuestionEvent | null }
  /** `tail`: the end of the phrase that answer-now has cut. */
  | { type: 'revise'; question: QuestionEvent; tail?: boolean }
  | { type: 'duplicate'; of: string }
  | { type: 'reanswer'; question: QuestionEvent }
  | { type: 'expand'; question: QuestionEvent }

export interface CoordinatorOptions {
  /** Practice mode: the user reads questions aloud themselves. */
  answerUserSource: boolean
  dupWindowMs: number
  dupThreshold: number
  /** A question split by VAD into several utterances: gap below this merges them. */
  continuationGapMs: number
  followUpWindowMs: number
  /** A question that has grown this long is not added to any more: it is a monologue by now. */
  maxChars: number
  maxSpanMs: number
}

export const DEFAULT_COORDINATOR: CoordinatorOptions = {
  answerUserSource: false,
  dupWindowMs: 20_000,
  dupThreshold: 0.85,
  continuationGapMs: 3_500,
  followUpWindowMs: 30_000,
  maxChars: 1000,
  maxSpanMs: 60_000
}

// The end of a phrase is timed by the clock and the start of the next one by the frames it has gathered, so behind a short pause
// the two can come out a little overlapped.
const CLOCK_JITTER_MS = 300
// How far behind a cut its tail may start. The cut takes 240 ms of the pause and the preroll of the next phrase as much again,
// so this is a real pause of up to 2 s: a breath or a search for a word. A longer one usually ends the turn.
const CUT_TAIL_MS = 1500

/** What may still join the active question: any of its continuations, only the tail of a cut phrase, or nothing. */
export type Joins = 'any' | 'tail' | 'none'

// Each takes a reading time before the next, so a fourth would be answered more than a minute late.
const MAX_PENDING = 3

interface Tracked extends Utterance {
  consumed: boolean
}

export class QuestionCoordinator {
  private activeQ: QuestionEvent | null = null
  private history: QuestionEvent[] = []
  private pending: (Candidate & { u: Utterance })[] = []
  private recent: Tracked[] = []
  private cutEndMs: number | null = null

  constructor(
    private sessionId: string,
    private opts: CoordinatorOptions,
    private newId: () => string
  ) {}

  get active(): QuestionEvent | null {
    return this.activeQ
  }
  get candidates(): Candidate[] {
    return this.pending.map(({ u: _u, ...c }) => c)
  }
  get questions(): QuestionEvent[] {
    return this.history
  }
  /** The question whose turn is next of those held while an answer is read. */
  get waiting(): Candidate | null {
    return this.queue()[0] ?? null
  }

  get waitingIds(): string[] {
    return this.queue().map((p) => p.questionId)
  }

  /** Whether a phrase that is still being spoken may turn out to be the rest of that question. */
  mayContinueWaiting(source: Source, startMs: number, partial: string): boolean {
    const [held, ...later] = this.queue()
    // A phrase can only belong to the latest of those that wait.
    if (later.some((p) => p.u.source === source)) return false
    if (held?.u.source !== source || !this.fits(held.text, held.u.startMs, startMs)) return false
    const gap = startMs - held.u.endMs
    if (this.follows(gap)) return true
    const { kind, confidence } = classify(partial)
    return kind === 'follow_up' && confidence === 'high' && gap <= this.opts.followUpWindowMs
  }

  private fits(text: string, startMs: number, endMs: number): boolean {
    return text.length <= this.opts.maxChars && endMs - startMs <= this.opts.maxSpanMs
  }

  private follows(gap: number): boolean {
    return gap >= -CLOCK_JITTER_MS && gap <= this.opts.continuationGapMs
  }

  private queue() {
    const floor = this.activeQ?.endMs ?? -1
    return this.pending.filter((p) => p.held && p.u.endMs > floor)
  }

  isCurrent(questionId: string, revision: number): boolean {
    return !!this.activeQ && this.activeQ.questionId === questionId && this.activeQ.revision === revision
  }

  /** `hold`: the user is reading an answer, so a new question waits as a candidate instead of replacing it. */
  onUtterance(u: Utterance, hold = false, allow: Joins = 'any'): Decision {
    const text = u.text.trim()
    if (!text) return { type: 'ignore', reason: 'empty' }
    this.recent = this.recent.filter((r) => u.endMs - r.endMs < 60_000)

    if (u.source === 'user') {
      // Speakers instead of headphones: the mic hears the remote voice too.
      const echo = this.recent.find((r) => r.source === 'remote' && Math.abs(r.startMs - u.startMs) < 2500 && similarity(r.text, text) >= 0.6)
      if (echo) return { type: 'ignore', reason: 'echo' }
      if (this.activeQ && isExpandRequest(text)) return { type: 'expand', question: this.activeQ }
      if (!this.opts.answerUserSource) {
        this.recent.push({ ...u, text, consumed: true })
        return { type: 'ignore', reason: 'own_speech' }
      }
    }

    const tracked: Tracked = { ...u, text, consumed: false }
    this.recent.push(tracked)
    const { kind, confidence } = classify(text)
    if (kind === 'small_talk') {
      tracked.consumed = true
      return { type: 'ignore', reason: 'small_talk' }
    }

    const dupOf = this.history.find((q) => u.endMs - q.endMs < this.opts.dupWindowMs && similarity(q.text, text) >= this.opts.dupThreshold)
    const a = this.activeQ
    let rest: string | null = null
    if (a && a.source === u.source) {
      const sim = similarity(a.text, text)
      if (sim >= this.opts.dupThreshold && u.endMs - a.endMs < this.opts.dupWindowMs) {
        tracked.consumed = true
        return { type: 'duplicate', of: a.questionId }
      }
    }
    const waiting = this.pending.findLast((p) => p.held && p.u.source === u.source)
    if (waiting) {
      const gap = u.startMs - waiting.u.endMs
      if (similarity(waiting.text, text) >= this.opts.dupThreshold && u.endMs - waiting.u.endMs < this.opts.dupWindowMs) {
        tracked.consumed = true
        return { type: 'duplicate', of: waiting.questionId }
      }
      // The rest of a question that waits belongs to it, not to the one being read.
      const more = this.follows(gap) && kind !== 'unknown'
      const full = `${waiting.text} ${more ? '' : '→ '}${text}`
      if ((more || (kind === 'follow_up' && confidence === 'high' && gap <= this.opts.followUpWindowMs)) && this.fits(full, waiting.u.startMs, u.endMs)) {
        tracked.consumed = true
        return this.propose(full, { ...u, text: full, startMs: waiting.u.startMs }, mergeKind(waiting.kind, more ? kind : waiting.kind), true, waiting)
      }
    }
    if (a && a.source === u.source) {
      const gap = u.startMs - a.endMs
      const behindCut = a.endMs === this.cutEndMs && gap >= -CLOCK_JITTER_MS && gap <= CUT_TAIL_MS && !dupOf
      // Once answered, the question is final: merging later speech into it would wipe the answer being read.
      const open = a.status !== 'answered'
      const full = `${a.text} ${text}`
      if (behindCut) {
        this.cutEndMs = null
        // The answer the user asked for goes on, and a new question waits beside it.
        if (startsQuestion(text)) return this.ask(text, u, kind, tracked, true)
        tracked.consumed = true
        if (open && allow !== 'none') return { ...this.revise(a, full, u.endMs, mergeKind(a.kind, kind)), tail: true }
        return this.propose(full, { ...u, text: full, startMs: a.startMs }, mergeKind(a.kind, kind), true)
      }
      const joins = this.follows(gap) && kind !== 'unknown' && this.fits(full, a.startMs, u.endMs)
      const revisable = open && allow === 'any'
      if (revisable && joins) {
        tracked.consumed = true
        return this.revise(a, full, u.endMs, mergeKind(a.kind, kind))
      }
      // In practice mode my own voice soon after the answer is me reading it aloud, not more of the question.
      if (joins && u.source === 'remote') rest = full
      if (kind === 'follow_up' && confidence === 'high' && u.startMs - a.endMs <= this.opts.followUpWindowMs) {
        if (!this.fits(a.text, a.startMs, u.endMs)) return this.ask(text, u, kind, tracked, hold)
        const full = `${a.text} → ${text}`
        if (!revisable) return this.ask(full, { ...u, text: full }, a.kind, tracked, hold)
        tracked.consumed = true
        return this.revise(a, full, u.endMs, a.kind)
      }
    }

    if (dupOf) {
      tracked.consumed = true
      return { type: 'duplicate', of: dupOf.questionId }
    }

    const askable = kind === 'question' || kind === 'coding_task' || kind === 'screen_reference' || kind === 'follow_up'
    if (askable && confidence === 'high') return this.ask(text, u, kind, tracked, hold)
    if (a && rest) {
      tracked.consumed = true
      return this.propose(rest, { ...u, text: rest, startMs: a.startMs }, mergeKind(a.kind, kind), true)
    }
    if (askable) return this.propose(text, u, kind, false)
    return { type: 'ignore', reason: kind }
  }

  private ask(text: string, u: Utterance, kind: UtteranceKind, tracked: Tracked, hold: boolean): Decision {
    if (hold) return this.propose(text, u, kind, true)
    tracked.consumed = true
    return this.open(text, u, kind, 'auto')
  }

  private propose(text: string, u: Utterance, kind: UtteranceKind, held: boolean, prev?: Candidate): Decision {
    const reason = held ? 'вы читаете ответ' : 'нет явных признаков вопроса'
    const candidate: Candidate = { questionId: prev?.questionId ?? this.newId(), text, kind, reason, ...(held && { held }) }
    const others = this.pending.filter((p) => p !== prev)
    // With no room left a mere possible question goes first, then the oldest: the talk has moved on furthest from it.
    while (others.length >= MAX_PENDING)
      others.splice(
        Math.max(
          0,
          others.findIndex((p) => !p.held)
        ),
        1
      )
    this.pending = [...others, { ...candidate, u }]
    return { type: 'candidate', candidate }
  }

  /** «Ответить сейчас» — always available, even when auto-detection found nothing. */
  manual(trigger: QuestionTrigger, typed?: string): Decision {
    if (typed?.trim()) {
      const t = typed.trim()
      // I anchor a typed question at the latest heard speech, so everything said so far stays in its context window.
      const now = Math.max(this.activeQ?.endMs ?? 0, this.recent.at(-1)?.endMs ?? 0)
      return this.open(t, { source: 'user', text: t, startMs: now, endMs: now }, classify(t).kind, 'typed')
    }
    // Anything heard before the active question is older than it, so it must not replace it.
    const floor = this.activeQ?.endMs ?? -1
    const fresh = this.recent.filter((r) => !r.consumed && r.endMs > floor)
    const held = this.queue().at(-1)
    const last = held ?? this.pending.at(-1)
    if (last && last.u.endMs > floor && last.u.endMs >= (fresh.at(-1)?.endMs ?? 0)) return this.confirmCandidate(last.questionId, trigger)
    if (fresh.length) {
      const lastEnd = fresh[fresh.length - 1].endMs
      const span = fresh.filter((r) => lastEnd - r.startMs <= 15_000 && (!held || r.endMs > held.u.endMs)).slice(-2)
      for (const r of span) r.consumed = true
      // A question that waited is not lost when something was said after it: I answer both.
      const text = [...(held ? [held.text] : []), ...span.map((r) => r.text)].join(' ')
      const kind = held?.kind ?? classify(text).kind
      const startMs = held?.u.startMs ?? span[0].startMs
      return this.open(text, { source: span[span.length - 1].source, text, startMs, endMs: lastEnd }, kind === 'statement' ? 'question' : kind, trigger)
    }
    if (this.activeQ) return { type: 'reanswer', question: this.activeQ }
    return { type: 'ignore', reason: 'nothing_to_answer' }
  }

  /** Answer-now has been pressed; `cut`: it ended the phrase behind the active question short, so its tail can follow. */
  phraseCut(cut = true): void {
    this.cutEndMs = cut ? (this.activeQ?.endMs ?? null) : null
  }

  confirmCandidate(id: string, trigger: QuestionTrigger = 'manual'): Decision {
    const c = this.pending.find((p) => p.questionId === id)
    if (!c) return { type: 'ignore', reason: 'no_candidate' }
    this.pending = this.pending.filter((p) => p !== c)
    this.consume(c.u)
    return this.open(c.text, c.u, c.kind, trigger, c.questionId)
  }

  dismissCandidate(id: string): void {
    const c = this.pending.find((p) => p.questionId === id)
    // The answer key must not bring back a question the user has turned down.
    if (c?.held) this.consume(c.u)
    this.pending = this.pending.filter((p) => p !== c)
  }

  private consume(u: Utterance): void {
    const tracked = this.recent.find((r) => r.startMs === u.startMs && r.source === u.source)
    if (tracked) tracked.consumed = true
  }

  /** User corrected a misrecognized question. */
  edit(text: string): Decision {
    if (!this.activeQ || !text.trim()) return { type: 'ignore', reason: 'no_active' }
    return this.revise(this.activeQ, text.trim(), this.activeQ.endMs, classify(text).kind)
  }

  /** «Следующий вопрос»: I clear the board without inventing a new question. */
  clear(): void {
    if (this.activeQ) this.activeQ = { ...this.activeQ, status: 'dismissed' }
    this.activeQ = null
    this.pending = []
  }

  markAnswered(questionId: string, revision: number): void {
    if (this.isCurrent(questionId, revision)) this.activeQ = { ...this.activeQ!, status: 'answered' }
  }

  private open(text: string, u: Utterance, kind: UtteranceKind, trigger: QuestionTrigger, id?: string): Decision {
    const prev = this.activeQ
    const q: QuestionEvent = {
      sessionId: this.sessionId,
      questionId: id ?? this.newId(),
      revision: 1,
      source: u.source,
      text,
      startMs: u.startMs,
      endMs: u.endMs,
      kind,
      status: 'confirmed',
      supersedes: prev?.questionId ?? null,
      trigger
    }
    if (prev) this.history = this.history.map((h) => (h.questionId === prev.questionId ? { ...h, status: 'superseded' } : h))
    this.history.push(q)
    if (this.history.length > 200) this.history.shift()
    this.activeQ = q
    // Candidates heard before this question are behind it now.
    this.pending = this.pending.filter((p) => p.u.endMs > u.endMs && similarity(p.text, text) < this.opts.dupThreshold)
    return { type: 'new', question: q, superseded: prev }
  }

  private revise(a: QuestionEvent, text: string, endMs: number, kind: UtteranceKind): Extract<Decision, { type: 'revise' }> {
    const q: QuestionEvent = { ...a, text, endMs, kind, revision: a.revision + 1, status: 'confirmed' }
    this.history = this.history.map((h) => (h.questionId === a.questionId ? q : h))
    this.activeQ = q
    return { type: 'revise', question: q }
  }
}

function mergeKind(a: UtteranceKind, b: UtteranceKind): UtteranceKind {
  if (a === 'coding_task' || b === 'coding_task') return 'coding_task'
  if (a === 'screen_reference' || b === 'screen_reference') return 'screen_reference'
  return a
}
