import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
vi.mock('../src/renderer/lib/api', () => ({ api: {}, isMac: false }))
import { DEFAULT_COORDINATOR, QuestionCoordinator } from '../src/main/session/coordinator'
import { emptySnapshot } from '../src/main/session/manager'
import { WaitingCard } from '../src/renderer/overlay/WaitingCard'
import { setLang, UI_LANGS } from '../src/shared/i18n'
import type { AppSnapshot } from '../src/shared/types'

const HEARD = ['Что такое индекс в базе данных?', 'Расскажите про уровни изоляции транзакций', 'Чем поток отличается от процесса?']

/** The first is being answered, the rest came while it was read. */
function scene(heard = HEARD.length) {
  let n = 0
  const c = new QuestionCoordinator('s', DEFAULT_COORDINATOR, () => `q${++n}`)
  HEARD.slice(0, heard).forEach((text, i) => c.onUtterance({ source: 'remote', text, startMs: i * 8000, endMs: i * 8000 + 2000 }, i > 0))
  const snap: AppSnapshot = { ...emptySnapshot(), sessionId: 's', activeQuestion: c.active, candidates: c.candidates, waiting: c.waitingIds }
  return { c, snap }
}
const card = (snap: AppSnapshot, autoAnswer: boolean, answerKey = 'Control+Enter') =>
  renderToStaticMarkup(createElement(WaitingCard, { snap, autoAnswer, answerKey }))

afterEach(() => setLang('en'))

describe('the waiting question in the overlay', () => {
  it('with auto-answer it is the one whose turn is next, with the number of those that wait', () => {
    setLang('ru')
    const { c, snap } = scene()
    const out = card(snap, true)
    expect(out).toContain(c.waiting!.text)
    expect(out).toContain(HEARD[1])
    expect(out).not.toContain(HEARD[2])
    expect(out).toContain('Ждут вопросы: 2')
  })

  it('the key is not promised for a question it will not take', () => {
    setLang('ru')
    const { c, snap } = scene()
    const out = card(snap, true)
    expect(out).toMatch(/>Ответить <\/button>/)
    expect(out).toContain('<kbd>Ctrl + Enter</kbd> — ответить на последний, остальные снять')
    const taken = c.manual('hotkey')
    expect(taken.type === 'new' && taken.question.text).toBe(HEARD[2])
    expect(c.waitingIds).toEqual([])
  })

  it('without auto-answer only the key answers, so it shows the one the key takes', () => {
    setLang('ru')
    const { c, snap } = scene()
    const out = card(snap, false)
    expect(out).toContain(HEARD[2])
    expect(out).toMatch(/>Ответить <kbd>Ctrl \+ Enter<\/kbd><\/button>/)
    expect(out).toContain('Ждут вопросы: 2')
    expect(out).not.toContain('последний')
    const taken = c.manual('hotkey')
    expect(taken.type === 'new' && taken.question.text).toBe(HEARD[2])
  })

  it('a single one is shown with its key and without a count', () => {
    setLang('ru')
    for (const auto of [true, false]) {
      const out = card(scene(2).snap, auto)
      expect(out).toContain(HEARD[1])
      expect(out).toMatch(/Ответить <kbd>/)
      expect(out).not.toContain('Ждут')
    }
  })

  it('says nothing of the key when there is none, and shows nothing when nothing waits', () => {
    expect(card(scene().snap, true, '')).not.toContain('kbd')
    expect(card(scene(1).snap, true)).toBe('')
  })

  it('has its text in every language', () => {
    const texts = UI_LANGS.map((l) => {
      setLang(l)
      return card(scene().snap, true).replace(/<[^>]+>/g, '')
    })
    expect(new Set(texts).size).toBe(4)
  })
})
