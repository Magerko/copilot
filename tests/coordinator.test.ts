import { describe, expect, it } from 'vitest'
import { AnswerBoard } from '../src/main/session/board'
import { DEFAULT_COORDINATOR, QuestionCoordinator } from '../src/main/session/coordinator'
import { classify, similarity, startsQuestion } from '../src/main/session/detector'
import type { AnswerEvent } from '../src/shared/types'

let n = 0
const id = () => `id${++n}`
const coord = (practice = false) => new QuestionCoordinator('s', { ...DEFAULT_COORDINATOR, answerUserSource: practice }, id)

describe('classify', () => {
  it.each([
    ['Explain idempotency in REST APIs', 'question'],
    ['Расскажите про ваш опыт с PostgreSQL', 'question'],
    ['Розкажіть про ваш досвід з Kubernetes', 'question'],
    ['Как работает сборщик мусора в Java', 'question'],
    ['Чи працювали ви з Kafka', 'question'],
    ['Есть ли у вас опыт с микросервисами', 'question'],
    ['Напишите функцию разворота связного списка', 'coding_task'],
    ['Посмотрите на код на экране', 'screen_reference'],
    ['А почему именно так?', 'follow_up'],
    ['Как дела?', 'small_talk'],
    ['Can you hear me?', 'small_talk'],
    ['Мы сейчас используем микросервисную архитектуру в компании', 'statement']
  ])('%s → %s', (text, kind) => {
    expect(classify(text).kind).toBe(kind)
  })

  it.each([
    'Как вы?',
    'Как дела?',
    'Как ты?',
    'Как вы сегодня?',
    'Ну как вы там?',
    'Как вы себя чувствуете?',
    'Как вы поживаете?',
    'Как вы добрались?',
    'Как вы провели выходные?',
    'Как вы, Иван?',
    'Здравствуйте, как вы?',
    'Привет, как дела?',
    'Як ви?',
    'Як справи?',
    'Як ви сьогодні?',
    'Як ви почуваєтесь?',
    'Добрий день, як ви?',
    'How are you?',
    'How are you doing today?',
    'Hi John, how are you feeling?',
    'How are you, John?',
    'Hello, how are you doing?'
  ])('greeting: %s', (text) => {
    expect(classify(text).kind).toBe('small_talk')
  })

  it.each([
    'Как вы тестируете API?',
    'Как вы тестируете API',
    'Как вы описываете дефект?',
    'Как вы проводите регрессию?',
    'Как вы оцениваете задачи?',
    'Как вы пишете автотесты?',
    'Как вы относитесь к переработкам?',
    'Как вы настраиваете кэш?',
    'Как вы себя проявляете в конфликте?',
    'Как вы сейчас тестируете релизы?',
    'Как вы решаете конфликты в команде?',
    'Как вы, будучи лидом, проводите код-ревью?',
    'Как ты отлаживаешь утечки памяти?',
    'Как вы чувствуете себя в роли лида?',
    'Как вы там настроили мониторинг?',
    'Хорошо, как вы выбираете базу данных?',
    'Расскажите, как вы тестируете API',
    'Как дела с покрытием тестами?',
    'Как вы провели миграцию базы?',
    'Как вы сами пишете юнит-тесты?',
    'Як ви тестуєте API?',
    'Як ви пишете автотести?',
    'Як ви оцінюєте задачі?',
    'Як ви проводите регресію?',
    'Як ви вирішуєте конфлікти в команді?',
    'Як ти налагоджуєш витоки памʼяті?',
    'Як ви зараз деплоїте сервіси?',
    'Як ви ставитесь до парного програмування?',
    'Розкажіть, як ви тестуєте API',
    'Як справи з покриттям тестами?',
    'How are you testing this?',
    'How are you handling errors?',
    'How are you doing code review?',
    'How are you doing load testing today?',
    'How are you managing test data?',
    'So how are you deploying it?',
    'How are you feeling about on-call duty?',
    'How are you storing secrets?',
    'How are you going to scale it?',
    'How are you all splitting the work?'
  ])('a real question, not a greeting: %s', (text) => {
    expect(classify(text)).toEqual({ kind: 'question', confidence: 'high' })
  })

  it.each([
    'Здравствуйте, расскажите о себе',
    'Здравствуйте! Расскажите о себе.',
    'Здравствуйте, Иван, расскажите о себе',
    'здравствуйте расскажите о себе',
    'Привет, чем ты занимаешься на работе?',
    'Добрый день, какой у вас опыт?',
    'Добрый день, ваш опыт с Docker?',
    'Спасибо, а как работает индекс?',
    'Спасибо, как работает индекс',
    'Спасибо, Иван, расскажите об индексах',
    'Спасибо за ответ. Что такое мьютекс?',
    'Понятно, спасибо. А как вы тестируете API?',
    'Большое спасибо, сколько памяти нужно Redis?',
    'Отлично, спасибо, опишите ваш последний проект',
    'Расскажите о себе, спасибо',
    'Спасибо, у вас есть вопросы?',
    'Спасибо, можете рассказать про индексы',
    'Hello, tell me about yourself',
    'Hello John, tell me about yourself',
    'Hi, what is a mutex?',
    'Good morning, where do you work now?',
    'Thank you, how does an index work?',
    'Thanks, can you explain garbage collection?',
    'Great, thank you. Describe your last project.',
    'Nice to meet you, tell me about yourself',
    'Thanks, do you have any questions?',
    'Добрий день, розкажіть про себе',
    'Вітаю, чим ви займаєтесь на роботі?',
    'Дякую, а як працює індекс?',
    'Дякую, як працює індекс',
    'Привіт, розкажи про свій досвід',
    'Дякую за відповідь. Що таке Redis?',
    'Дуже дякую, опишіть ваш останній проєкт',
    'Дякую, чи працювали ви з Kafka',
    'Спасибо, теперь расскажите про Kafka'
  ])('a question beside a greeting or thanks: %s', (text) => {
    expect(classify(text)).toEqual({ kind: 'question', confidence: 'high' })
  })

  it.each([
    'Здравствуйте',
    'Здравствуйте, Иван!',
    'Здравствуйте, меня хорошо слышно?',
    'Привет, ты меня слышишь?',
    'Добрый день, вы готовы начать?',
    'Добрый день, как ваши дела?',
    'Здравствуйте, как добрались?',
    'Здравствуйте, рад, что вы пришли',
    'Здравствуйте, как к вам обращаться?',
    'Привет всем, можем начинать?',
    'Спасибо',
    'Спасибо большое, до свидания',
    'Спасибо, что пришли',
    'Спасибо, что уделили нам время',
    'Спасибо, понятно, как это работает',
    'Спасибо, понял, как это работает',
    'Спасибо, как раз вовремя',
    'Спасибо, так как мы закончили раньше',
    'Спасибо, когда будет время, посмотрю',
    'Спасибо, какой интересный рассказ',
    'Спасибо, всё понятно',
    'Хорошо, спасибо',
    'Hello everyone',
    'Hello, can you hear me?',
    'Hi John, nice to meet you',
    'Good morning, are you ready to start?',
    'Hello, how is it going?',
    'Hello, how are things?',
    'Hello, how was your weekend?',
    'Thank you for coming',
    'Thank you, have a nice day',
    'Thanks, that was clear',
    'Thank you, what a great answer',
    'Thanks, give me one second',
    'Добрий день',
    'Добрий день, мене добре чути?',
    'Вітаю, ви готові почати?',
    'Привіт, як ваші справи?',
    'Дякую, що прийшли',
    'Дякую, все зрозуміло',
    'Щиро дякую, гарного дня'
  ])('only a greeting or thanks: %s', (text) => {
    expect(classify(text)).toEqual({ kind: 'small_talk', confidence: 'high' })
  })

  it('a phrase that joins the previous question or orders code stays what it is after thanks', () => {
    expect(classify('Спасибо, а почему именно B-tree?').kind).toBe('follow_up')
    expect(classify('Спасибо, а если база упадёт?').kind).toBe('follow_up')
    expect(classify('Thanks, what about replication?').kind).toBe('follow_up')
    expect(classify('Дякую, а чому саме так?').kind).toBe('follow_up')
    expect(classify('Большое спасибо, зачем нужен Redis?')).toEqual(classify('Зачем нужен Redis?'))
    expect(classify('Good morning, why did you leave your job?')).toEqual(classify('Why did you leave your job?'))
    expect(classify('Спасибо, напишите функцию разворота списка').kind).toBe('coding_task')
    expect(classify('Привет, посмотрите на код на экране').kind).toBe('screen_reference')
  })

  it('a greeting in front of a longer question does not hide it, and of a longer courtesy does not make one', () => {
    expect(classify('Здравствуйте, расскажите о себе и о вашем опыте работы с базами данных')).toEqual({ kind: 'question', confidence: 'high' })
    expect(classify('Спасибо, что уделили нам время и пришли сегодня к нам на встречу').kind).toBe('statement')
  })

  it.each([
    'Как у вас дела?',
    'Как у вас дела',
    'Как у тебя дела',
    'Как у тебя сегодня дела?',
    'Ну как у вас дела?',
    'А как у вас дела?',
    'Как у вас дела, Иван?',
    'Как ваши дела?',
    'Как ваши дела',
    'Как твои дела сегодня?',
    'Здравствуйте, как у вас дела?',
    'Як у вас справи?',
    'Як у вас справи',
    'Як у тебе справи?',
    'Як ваші справи?',
    'Як ваші справи'
  ])('a greeting about somebody’s affairs: %s', (text) => {
    expect(classify(text)).toEqual({ kind: 'small_talk', confidence: 'high' })
  })

  it.each([
    'Как у вас дела с покрытием тестами?',
    'Как у вас дела с покрытием тестами',
    'Как у вас сейчас дела с наймом?',
    'Как ваши дела со сроками релиза?',
    'Как у вас дела обстоят с тестами?',
    'Как у вас устроено ревью?',
    'Як у вас справи з покриттям тестами?',
    'Як у вас справи із наймом людей?',
    'Як у вас влаштовано ревʼю?'
  ])('a question about affairs, not a greeting: %s', (text) => {
    expect(classify(text)).toEqual({ kind: 'question', confidence: 'high' })
  })

  it.each([
    'Здравствуйте, как дела? Расскажите о себе',
    'Здравствуйте! Как дела? Расскажите о себе.',
    'Здравствуйте, Иван, как дела? Расскажите о себе',
    'здравствуйте как дела расскажите о себе',
    'Как дела? Расскажите о себе',
    'Как у вас дела? Расскажите о себе',
    'Как дела? Иван, расскажите о себе',
    'Как дела, Иван? Расскажите о себе',
    'Как дела, опишите проект.',
    'Как вы, опишите проект.',
    'Как дела? Рад вас видеть. Расскажите о себе',
    'Привет, как дела? Меня слышно? Расскажите про индексы',
    'Привет, как дела, расскажите про индексы',
    'Как дела, какой у вас опыт с Docker?',
    'Здравствуйте, как дела? У вас есть опыт с Kafka?',
    'Добрый день, как вы? Чем вы занимаетесь на работе?',
    'Как вы, Иван? Расскажите о себе',
    'Как поживаете? Что такое мьютекс?',
    'Добрый день, как добрались? Опишите ваш последний проект',
    'Здравствуйте, как у вас дела, как вы тестируете API?',
    'Hello, how are you? Tell me about yourself',
    'Hello, how are you, tell me about yourself',
    'hello how are you tell me about yourself',
    'How are you? Tell me about yourself',
    'Hi John, how are you doing today? What is a mutex?',
    'Hello, how are you? I am fine, thanks. Describe your last project',
    'Hello, how is it going? Can you explain garbage collection?',
    'How are things? Where do you work now?',
    'Вітаю, як справи? Розкажіть про себе',
    'Як справи? Розкажіть про себе',
    'Як у вас справи? Розкажіть про ваш досвід',
    'Добрий день, як ви? Чим ви займаєтесь на роботі?',
    'Привіт, як справи, розкажи про свій досвід',
    'Як справи? Чи працювали ви з Kafka'
  ])('a question behind a greeting that is one itself: %s', (text) => {
    expect(classify(text)).toEqual({ kind: 'question', confidence: 'high' })
    expect(startsQuestion(text)).toBe(text !== 'Здравствуйте, как дела? У вас есть опыт с Kafka?')
  })

  it.each([
    'Здравствуйте, как дела? Как настроение?',
    'Привет, как дела? Как семья?',
    'Как дела? Меня слышно?',
    'Как дела? Как ваша семья?',
    'Как дела, не устали с дороги?',
    'Как дела? У меня всё хорошо',
    'Как дела? Рад вас видеть',
    'Как дела? Что нового?',
    'Как вы? Готовы начать?',
    'Привет, как дела? Как прошли выходные?',
    'Hello, how are you? Can you hear me?',
    'How are you? Are you ready to start?',
    'How are you? Nice to meet you',
    'Hi, how are you? How was your weekend?',
    'Як справи? Як настрій?',
    'Вітаю, як справи? Мене чути?',
    'Як ви? Готові почати?'
  ])('a greeting that goes on: %s', (text) => {
    expect(classify(text)).toEqual({ kind: 'small_talk', confidence: 'high' })
  })

  it('what stands behind a greeting question is judged by itself', () => {
    expect(classify('Как дела? Напишите функцию разворота списка').kind).toBe('coding_task')
    expect(classify('Привет, как дела? Посмотрите на код на экране').kind).toBe('screen_reference')
    expect(classify('Hello, how are you? Why did you leave your job?')).toEqual(classify('Why did you leave your job?'))
    expect(classify('Здравствуйте, как дела? Расскажите о себе и о вашем опыте работы с базами данных')).toEqual({ kind: 'question', confidence: 'high' })
  })

  it('question without question word or mark is only a low-confidence candidate', () => {
    expect(classify('ваш опыт с докером?').confidence).toBe('high')
    expect(classify('ну а докер').kind).not.toBe('question')
  })
})

describe('a text of no natural length', () => {
  const long = 'слово '.repeat(400)

  it('is judged by its first 2000 characters', () => {
    expect(classify(`${long}посмотрите на экран`).kind).toBe('statement')
    expect(classify(`${long}какой тут алгоритм`).kind).toBe('statement')
    expect(startsQuestion(`${long}интересно, как это работает`)).toBe(false)
    expect(classify(`Посмотрите на экран ${long}`).kind).toBe('screen_reference')
    expect(startsQuestion(`Расскажите про индексы ${long}`)).toBe(true)
    // A phrase that is just long keeps all of itself.
    expect(classify(`${'слово '.repeat(300)}какой тут алгоритм`).kind).toBe('coding_task')
  })

  it('still ends with its question mark', () => {
    expect(classify(`${long}верно? `)).toEqual({ kind: 'question', confidence: 'high' })
    expect(classify(`${long}верно?  да.`).kind).toBe('statement')
  })

  it('does not take long', () => {
    for (const s of [`как дела${'. , '.repeat(6000)}x`, `как дела${', '.repeat(12_000)}x`, `как дела${'!'.repeat(24_000)}x`, 'как дела? '.repeat(2000), 'как дела, иван, '.repeat(2000)]) {
      const t0 = performance.now()
      classify(s)
      startsQuestion(s)
      // About 20 ms; judging all of it took over a second.
      expect(performance.now() - t0, s.slice(0, 20)).toBeLessThan(300)
    }
  })
})

describe('similarity', () => {
  it('near-identical ASR variants are similar, different questions are not', () => {
    expect(similarity('Explain idempotency in REST APIs', 'explain idempotency in rest api')).toBeGreaterThan(0.85)
    expect(similarity('What is a mutex', 'How does garbage collection work')).toBeLessThan(0.4)
  })
})

describe('QuestionCoordinator', () => {
  it('new question supersedes the previous one', () => {
    const c = coord()
    const a = c.onUtterance({ source: 'remote', text: 'What is a mutex?', startMs: 0, endMs: 1500 })
    const b = c.onUtterance({ source: 'remote', text: 'How does garbage collection work in Java?', startMs: 20000, endMs: 22000 })
    expect(a.type).toBe('new')
    expect(b.type).toBe('new')
    if (b.type === 'new' && a.type === 'new') expect(b.question.supersedes).toBe(a.question.questionId)
  })

  it('continuation within the gap becomes a new revision, not a new question', () => {
    const c = coord()
    c.onUtterance({ source: 'remote', text: 'Tell me about databases.', startMs: 0, endMs: 1500 })
    const d = c.onUtterance({ source: 'remote', text: 'Specifically how indexes work.', startMs: 2500, endMs: 4000 })
    expect(d.type).toBe('revise')
    if (d.type === 'revise') expect(d.question.revision).toBe(2)
  })

  it('duplicate within the window is suppressed', () => {
    const c = coord()
    c.onUtterance({ source: 'remote', text: 'Explain idempotency in REST APIs', startMs: 0, endMs: 1500 })
    const d = c.onUtterance({ source: 'remote', text: 'explain idempotency in rest APIs', startMs: 9000, endMs: 10500 })
    expect(d.type).toBe('duplicate')
  })

  it('follow-up updates the current question with preserved context', () => {
    const c = coord()
    c.onUtterance({ source: 'remote', text: 'Как работает индекс в PostgreSQL?', startMs: 0, endMs: 1500 })
    const d = c.onUtterance({ source: 'remote', text: 'А почему B-tree, а не hash?', startMs: 15000, endMs: 16500 })
    expect(d.type).toBe('revise')
    if (d.type === 'revise') expect(d.question.text).toContain('PostgreSQL')
  })

  it('own speech is ignored in live mode but answered in practice mode', () => {
    expect(coord(false).onUtterance({ source: 'user', text: 'What is a mutex?', startMs: 0, endMs: 1000 }).type).toBe('ignore')
    expect(coord(true).onUtterance({ source: 'user', text: 'What is a mutex?', startMs: 0, endMs: 1000 }).type).toBe('new')
  })

  it('mic echo of the remote voice is ignored', () => {
    const c = coord(true)
    c.onUtterance({ source: 'remote', text: 'What is a mutex and when to use it?', startMs: 0, endMs: 2000 })
    expect(c.onUtterance({ source: 'user', text: 'what is a mutex and when to use it', startMs: 200, endMs: 2100 }).type).toBe('ignore')
  })

  it('ambiguous utterance becomes a candidate and answer-now confirms it', () => {
    const c = coord()
    const d = c.onUtterance({ source: 'remote', text: 'опыт с докером', startMs: 0, endMs: 1000 })
    expect(['candidate', 'ignore']).toContain(d.type)
    const m = c.manual('hotkey')
    expect(m.type).toBe('new')
  })

  it('answer-now takes the latest phrase, not an older candidate', () => {
    const c = coord()
    c.onUtterance({ source: 'remote', text: 'чем занимались', startMs: 0, endMs: 1000 })
    expect(c.candidates).toHaveLength(1)
    c.onUtterance({ source: 'remote', text: 'Мы сейчас используем микросервисную архитектуру в компании', startMs: 30_000, endMs: 32_000 })
    const m = c.manual('hotkey')
    expect(m.type === 'new' && m.question.text).toBe('Мы сейчас используем микросервисную архитектуру в компании')
  })

  it('answer-now re-answers the active question instead of reviving what was said before it', () => {
    const c = coord()
    c.onUtterance({ source: 'remote', text: 'чем занимались', startMs: 0, endMs: 1000 })
    c.onUtterance({ source: 'remote', text: 'Мы сейчас используем микросервисную архитектуру в компании', startMs: 2000, endMs: 4000 })
    c.onUtterance({ source: 'remote', text: 'Как работает сборщик мусора в Java?', startMs: 30_000, endMs: 32_000 })
    const m = c.manual('hotkey')
    expect(m.type === 'reanswer' && m.question.text).toBe('Как работает сборщик мусора в Java?')
  })

  it('answer-now picks up a statement in practice mode, but never my own speech in a call', () => {
    const said = { source: 'user' as const, text: 'Мы сейчас используем микросервисную архитектуру в компании', startMs: 0, endMs: 2000 }
    const c = coord(true)
    c.onUtterance(said)
    const m = c.manual('hotkey')
    expect(m.type === 'new' && m.question.source).toBe('user')
    const call = coord()
    call.onUtterance(said)
    expect(call.manual('hotkey').type).toBe('ignore')
  })

  it('the tail of a phrase cut by answer-now joins the question despite clock jitter and a short text', () => {
    for (const tail of ['и как он работает в Java?', 'в Java']) {
      const c = coord()
      c.onUtterance({ source: 'remote', text: 'Как работает сборщик мусора?', startMs: 0, endMs: 2000 })
      c.manual('hotkey')
      c.phraseCut()
      const d = c.onUtterance({ source: 'remote', text: tail, startMs: 1900, endMs: 3000 })
      expect(d.type === 'revise' && d.question.text).toBe(`Как работает сборщик мусора? ${tail}`)
      // Only the piece right behind the cut is its tail.
      expect(c.onUtterance({ source: 'remote', text: 'угу да', startMs: 3100, endMs: 3400 }).type).not.toBe('revise')
    }
  })

  describe('behind a phrase that answer-now has cut', () => {
    const Q = 'Когда вы используете блокировки'
    const states = ['open', 'answered', 'failed'] as const

    function cut(state: (typeof states)[number], source: 'remote' | 'user', wasCut = true) {
      const c = coord(true)
      const u = (text: string, startMs: number) => ({ source, text, startMs, endMs: startMs + 1500 })
      const d = c.onUtterance({ source, text: Q, startMs: 0, endMs: 2000 })
      c.manual('hotkey')
      c.phraseCut(wasCut)
      if (state === 'answered') c.markAnswered(d.type === 'new' ? d.question.questionId : '', 1)
      const hear = (text: string, gap: number, joins: 'any' | 'tail' = 'tail') => c.onUtterance(u(text, 2000 + gap), true, state === 'failed' ? 'none' : joins)
      return { c, hear }
    }

    it('its tail joins it, revising an answer that is not ready and waiting beside one that is', () => {
      for (const state of states)
        for (const source of ['remote', 'user'] as const)
          for (const text of ['в базе', 'в базе данных.', 'в базе данных?', 'и какие алгоритмы для этого есть', 'почему именно там'])
            for (const gap of [-300, 0, 250, 400, 800, 1500]) {
              const { c, hear } = cut(state, source)
              const d = hear(text, gap)
              const label = [state, source, text, gap].join(' ')
              if (state === 'open') expect(d.type === 'revise' && [d.tail, d.question.text], label).toEqual([true, `${Q} ${text}`])
              else {
                expect(c.candidates, label).toMatchObject([{ text: `${Q} ${text}`, held: true }])
                expect(c.active, label).toMatchObject({ text: Q, revision: 1 })
                const m = c.manual('hotkey')
                expect(m.type === 'new' && m.question.text, label).toBe(`${Q} ${text}`)
              }
            }
    })

    it('it is taken once', () => {
      for (const state of states) {
        const { c, hear } = cut(state, 'remote')
        hear('в базе', 0)
        const before = [c.active?.text, ...c.candidates.map((x) => x.text)]
        hear('и ещё', 1500)
        expect([c.active?.text, ...c.candidates.map((x) => x.text)], state).toEqual(before)
      }
    })

    it('what comes too late or too early, or with no cut at all, is not its tail', () => {
      for (const state of states) {
        for (const gap of [-301, 1501, 2500]) {
          const { c, hear } = cut(state, 'user')
          expect(hear('в базе', gap).type, `${state} ${gap}`).toBe('ignore')
          expect(c.active?.text).toBe(Q)
        }
        const { c, hear } = cut(state, 'user', false)
        expect(hear('в базе', 0).type, state).toBe('ignore')
        expect(hear('и в базе данных тоже', 0).type, state).toBe('ignore')
        expect(c.candidates).toEqual([])
      }
      // The second press found nothing to cut.
      const { c, hear } = cut('open', 'remote')
      c.phraseCut(false)
      expect(hear('в базе', 400).type).toBe('ignore')
    })

    it('a new question, small talk or a repetition is not its tail', () => {
      const news = ['Чем отличается процесс от потока?', 'Так, расскажите про индексы в базе данных', 'Напишите функцию разворота связного списка']
      for (const state of states)
        for (const source of ['remote', 'user'] as const)
          for (const joins of ['any', 'tail'] as const) {
            for (const text of news) {
              const { c, hear } = cut(state, source)
              hear(text, 400, joins)
              expect(c.active, text).toMatchObject({ text: Q, revision: 1 })
              expect(c.candidates, text).toMatchObject([{ text, held: true }])
            }
            for (const text of ['Спасибо', Q]) {
              const { c, hear } = cut(state, source)
              hear(text, 400, joins)
              expect(c.active, text).toMatchObject({ text: Q, revision: 1 })
              expect(c.candidates, text).toEqual([])
            }
          }
    })

    it('a repetition of an earlier question is not its tail either', () => {
      const c = coord()
      c.onUtterance({ source: 'remote', text: 'Чем отличается процесс от потока', startMs: 0, endMs: 2000 })
      c.onUtterance({ source: 'remote', text: Q, startMs: 6000, endMs: 8000 })
      c.manual('hotkey')
      c.phraseCut()
      expect(c.onUtterance({ source: 'remote', text: 'Чем отличается процесс от потока', startMs: 8200, endMs: 10_000 }, true, 'tail').type).toBe('duplicate')
    })
  })

  it('the tail of a question whose answer failed waits for the key with it, however short', () => {
    const c = coord()
    c.onUtterance({ source: 'remote', text: 'Как работает сборщик мусора?', startMs: 0, endMs: 2000 })
    c.manual('hotkey')
    c.phraseCut()
    expect(c.onUtterance({ source: 'remote', text: 'в Java', startMs: 1900, endMs: 3000 }, false, 'none').type).toBe('candidate')
    const m = c.manual('hotkey')
    expect(m.type === 'new' && m.question.text).toBe('Как работает сборщик мусора? в Java')
  })

  it('without a press overlapping timestamps and short texts are not merged', () => {
    for (const [text, startMs] of [
      ['Как он работает в Java?', 1650],
      ['в Java', 1900]
    ] as const) {
      const c = coord()
      c.onUtterance({ source: 'remote', text: 'Как работает сборщик мусора?', startMs: 0, endMs: 2000 })
      expect(c.onUtterance({ source: 'remote', text, startMs, endMs: 3000 }).type).not.toBe('revise')
    }
  })

  // A pause of 0.7–1 s: the phrase ends by the clock after 700 ms of it, the next one starts by its frames with the preroll.
  describe('behind a short pause that the clocks put at a little less than nothing', () => {
    const Q = 'Как вы спроектируете базу данных'
    const tails = ['для большого интернет-магазина', 'и какие индексы']
    const near = [-5, -20, -300]
    const u = (text: string, startMs: number, source: 'remote' | 'user' = 'remote') => ({ source, text, startMs, endMs: startMs + 1500 })

    function asked(state: 'open' | 'answered' | 'waiting') {
      const c = coord(true)
      const d = c.onUtterance(u(Q, 10_000))
      if (d.type !== 'new') throw new Error(d.type)
      if (state !== 'waiting') {
        if (state === 'answered') c.markAnswered(d.question.questionId, 1)
        return { c, end: 11_500 }
      }
      const w = coord(true)
      w.onUtterance(u('Что такое мьютекс и семафор?', 0))
      w.onUtterance(u(Q, 10_000), true)
      if (w.waiting?.text !== Q) throw new Error('not waiting')
      return { c: w, end: 11_500 }
    }

    it('the tail joins the open question', () => {
      for (const tail of tails)
        for (const gap of near) {
          const { c, end } = asked('open')
          const d = c.onUtterance(u(tail, end + gap))
          expect(d.type === 'revise' && d.question.text, `${tail} ${gap}`).toBe(`${Q} ${tail}`)
        }
    })

    it('it waits with the question whose answer is ready', () => {
      for (const tail of tails)
        for (const gap of near) {
          const { c, end } = asked('answered')
          c.onUtterance(u(tail, end + gap), true)
          expect(c.candidates, `${tail} ${gap}`).toMatchObject([{ text: `${Q} ${tail}`, held: true }])
          expect(c.active).toMatchObject({ text: Q, revision: 1 })
        }
    })

    it('it joins the question that waits, which is not answered before it', () => {
      for (const tail of tails)
        for (const gap of near) {
          const { c, end } = asked('waiting')
          expect(c.mayContinueWaiting('remote', end + gap, 'для'), `${tail} ${gap}`).toBe(true)
          c.onUtterance(u(tail, end + gap), true)
          expect(c.waiting?.text, `${tail} ${gap}`).toBe(`${Q} ${tail}`)
        }
    })

    it('a longer overlap is no pause, as before', () => {
      for (const state of ['open', 'answered', 'waiting'] as const)
        for (const tail of tails) {
          const { c, end } = asked(state)
          const before = [c.active?.text, ...c.candidates.map((x) => x.text)]
          expect(c.mayContinueWaiting('remote', end - 350, 'для')).toBe(false)
          expect(c.onUtterance(u(tail, end - 350), true).type, `${state} ${tail}`).toBe('ignore')
          expect([c.active?.text, ...c.candidates.map((x) => x.text)]).toEqual(before)
        }
    })

    it('what another person says does not join', () => {
      for (const state of ['open', 'answered', 'waiting'] as const)
        for (const tail of tails)
          for (const gap of [...near, 0, 400]) {
            const { c, end } = asked(state)
            const before = [c.active?.text, ...c.candidates.map((x) => x.text)]
            expect(c.mayContinueWaiting('user', end + gap, 'для')).toBe(false)
            c.onUtterance(u(tail, end + gap, 'user'), true)
            expect([c.active?.text, ...c.candidates.map((x) => x.text)], `${state} ${tail} ${gap}`).toEqual(before)
          }
    })

    it('a short text still does not join, nor does a repetition', () => {
      for (const text of ['угу да', Q]) {
        const { c, end } = asked('open')
        expect(c.onUtterance(u(text, end - 20)).type).not.toBe('revise')
      }
    })
  })

  describe('while an answer is being read', () => {
    const GC = 'Как работает сборщик мусора в Java?'
    const THREADS = 'Чем отличается процесс от потока?'
    const STATEMENT = 'Мы сейчас используем микросервисную архитектуру в компании'
    const say = (text: string, startMs: number, endMs: number) => ({ source: 'remote' as const, text, startMs, endMs })

    function answered() {
      const c = coord()
      const d = c.onUtterance(say(GC, 0, 2000))
      if (d.type !== 'new') throw new Error(d.type)
      c.markAnswered(d.question.questionId, 1)
      return c
    }

    it('speech after an answered question never rewrites it', () => {
      const c = answered()
      const d = c.onUtterance(say('А почему именно так?', 8000, 9000), true)
      expect(d.type === 'candidate' && d.candidate).toMatchObject({ text: `${GC} → А почему именно так?`, held: true })
      expect(c.active).toMatchObject({ text: GC, revision: 1 })
    })

    it('its second half waits together with the first, and the answer stays', () => {
      for (const half of ['и про поколения объектов в куче', 'или нет?']) {
        const c = answered()
        const d = c.onUtterance(say(half, 5400, 7000), true)
        expect(d.type === 'candidate' && d.candidate).toMatchObject({ text: `${GC} ${half}`, kind: 'question', held: true })
        expect(c.active).toMatchObject({ text: GC, revision: 1 })
        const m = c.manual('hotkey')
        expect(m.type === 'new' && m.question).toMatchObject({ text: `${GC} ${half}`, startMs: 0, endMs: 7000 })
        expect(c.manual('hotkey').type).toBe('reanswer')
      }
    })

    it('the second half goes on joining, and a dismissed one is not brought back', () => {
      const c = answered()
      c.onUtterance(say('и про поколения объектов в куче', 4000, 6000), true)
      c.onUtterance(say('и про паузы при полной сборке', 8000, 10_000), true)
      expect(c.candidates.map((x) => x.text)).toEqual([`${GC} и про поколения объектов в куче и про паузы при полной сборке`])
      c.dismissCandidate(c.candidates[0].questionId)
      expect(c.manual('hotkey').type).toBe('reanswer')
    })

    it('what was not a continuation before does not become a waiting question', () => {
      const cases: [string, Parameters<QuestionCoordinator['onUtterance']>[0]][] = [
        ['too late', say('и про поколения объектов в куче', 5600, 8000)],
        ['overlapping', say('и про поколения объектов в куче', 1650, 4000)],
        ['unknown', say('в куче', 2500, 3000)],
        ['small talk', say('Спасибо', 2500, 3000)],
        ['my voice', { ...say('и про поколения объектов в куче', 2500, 4000), source: 'user' }],
        ['the question again', say(GC, 2500, 4000)]
      ]
      for (const [name, u] of cases) {
        const c = answered()
        c.onUtterance(u, true)
        expect(c.candidates, name).toEqual([])
      }
      const own = answered()
      own.onUtterance(say(THREADS, 2500, 4000), true)
      expect(own.candidates.map((x) => x.text)).toEqual([THREADS])
    })

    it('in practice mode reading the answer aloud is not a second half', () => {
      const c = coord(true)
      const d = c.onUtterance({ ...say(GC, 0, 2000), source: 'user' })
      c.markAnswered(d.type === 'new' ? d.question.questionId : '', 1)
      expect(c.onUtterance({ ...say(STATEMENT, 3000, 5000), source: 'user' }, true).type).toBe('ignore')
    })

    it('the tail of a cut phrase whose answer is ready waits too', () => {
      const c = answered()
      c.phraseCut()
      c.onUtterance(say('и про поколения объектов в куче', 1900, 4000), true)
      expect(c.candidates.map((x) => x.text)).toEqual([`${GC} и про поколения объектов в куче`])
    })

    it('a follow-up after the reading time opens a new question that keeps the context', () => {
      const c = answered()
      const d = c.onUtterance(say('А почему именно так?', 25_000, 26_000))
      expect(d.type === 'new' && d.question.text).toBe(`${GC} → А почему именно так?`)
    })

    it('a question that is not answered yet is still completed by the next phrase', () => {
      const c = coord()
      c.onUtterance(say(GC, 0, 2000))
      expect(c.onUtterance(say('Какие бывают поколения?', 2500, 4000), true).type).toBe('revise')
    })

    it('a new question waits as a candidate and the answer key takes it', () => {
      const c = answered()
      expect(c.onUtterance(say(THREADS, 10_000, 12_000), true).type).toBe('candidate')
      expect(c.active?.text).toBe(GC)
      const m = c.manual('hotkey')
      expect(m.type === 'new' && m.question.text).toBe(THREADS)
      expect(c.candidates).toHaveLength(0)
      expect(c.manual('hotkey').type).toBe('reanswer')
    })

    it('the rest of a waiting question joins it, and its repetition is a duplicate', () => {
      const c = answered()
      c.onUtterance(say(THREADS, 10_000, 12_000), true)
      c.onUtterance(say('И какие бывают планировщики задач.', 13_000, 15_000), true)
      c.onUtterance(say('А почему так?', 25_000, 26_000), true)
      const text = `${THREADS} И какие бывают планировщики задач. → А почему так?`
      expect(c.candidates.map((x) => x.text)).toEqual([text])
      expect(c.onUtterance(say(text, 30_000, 33_000), true).type).toBe('duplicate')
      const m = c.manual('hotkey')
      expect(m.type === 'new' && m.question).toMatchObject({ text, startMs: 10_000, endMs: 26_000 })
      expect(c.manual('hotkey').type).toBe('reanswer')
    })

    it('what was said after a waiting question does not hide it from the answer key', () => {
      const c = answered()
      c.onUtterance(say(STATEMENT, 5600, 6000), true)
      c.onUtterance(say(THREADS, 10_000, 12_000), true)
      c.onUtterance(say('У нас в команде много кода на потоках', 30_000, 32_000), true)
      const m = c.manual('hotkey')
      expect(m.type === 'new' && m.question.text).toBe(`${THREADS} У нас в команде много кода на потоках`)
      expect(c.manual('hotkey').type).toBe('reanswer')
      c.onUtterance(say('Что такое индекс в базе данных?', 50_000, 52_000), true)
      c.onUtterance(say('У нас сейчас большая база', 56_000, 58_000), true)
      const next = c.manual('hotkey')
      expect(next.type === 'new' && next.question.text).toBe('Что такое индекс в базе данных? У нас сейчас большая база')
    })

    it('those that wait are taken in turn, at most three of them', () => {
      const c = answered()
      const qs = [
        THREADS,
        'Что такое индекс в базе данных?',
        'Где вы храните секреты приложения?',
        'Когда вы начали работать в компании?',
        'Сколько человек было в вашей команде?'
      ]
      qs.slice(0, 3).forEach((q, i) => c.onUtterance(say(q, 10_000 * (i + 1), 10_000 * (i + 1) + 2000), true))
      expect(c.waiting?.text).toBe(qs[0])
      c.confirmCandidate(c.waiting!.questionId, 'auto')
      expect(c.waiting?.text).toBe(qs[1])
      expect(c.candidates.map((x) => x.text)).toEqual(qs.slice(1, 3))
      // No room: a possible question goes first, then the oldest of those that wait.
      c.onUtterance(say('а докер?', 50_000, 51_000), true)
      c.onUtterance(say(qs[3], 60_000, 62_000), true)
      c.onUtterance(say(qs[4], 70_000, 72_000), true)
      expect(c.candidates.map((x) => x.text)).toEqual(qs.slice(2))
      expect(c.candidates.every((x) => x.held)).toBe(true)
      const m = c.manual('hotkey')
      expect(m.type === 'new' && m.question.text).toBe(qs[4])
      expect(c.candidates).toHaveLength(0)
    })

    it('a possible question does not push out one that waits', () => {
      const c = answered()
      c.onUtterance(say(THREADS, 10_000, 12_000), true)
      for (const [i, text] of ['а докер?', 'а кубер?', 'редис?', 'кафка?'].entries()) c.onUtterance(say(text, 20_000 + i * 10_000, 21_000 + i * 10_000), true)
      expect(c.candidates).toHaveLength(3)
      expect(c.waiting?.text).toBe(THREADS)
    })

    it('a phrase may only continue the latest of those that wait', () => {
      const c = answered()
      c.onUtterance(say(THREADS, 10_000, 12_000), true)
      expect(c.mayContinueWaiting('remote', 13_000, 'и')).toBe(true)
      c.onUtterance(say('Что такое индекс в базе данных?', 20_000, 22_000), true)
      expect(c.mayContinueWaiting('remote', 23_000, 'А почему именно так')).toBe(false)
    })

    it('a dismissed question stays dismissed for the answer key', () => {
      const c = answered()
      c.onUtterance(say(THREADS, 10_000, 12_000), true)
      c.dismissCandidate(c.candidates[0].questionId)
      const m = c.manual('hotkey')
      expect(m.type === 'reanswer' && m.question.text).toBe(GC)
    })

    it('confirming an older waiting question keeps the newer one waiting', () => {
      const c = answered()
      c.onUtterance(say(THREADS, 10_000, 12_000), true)
      c.onUtterance(say('Что такое индекс в базе данных?', 20_000, 22_000), true)
      c.confirmCandidate(c.candidates[0].questionId)
      expect(c.active?.text).toBe(THREADS)
      expect(c.candidates.map((x) => x.text)).toEqual(['Что такое индекс в базе данных?'])
    })

    it('only speech of the same person may continue a waiting question', () => {
      const c = coord(true)
      c.onUtterance({ source: 'remote', text: 'Чем отличается процесс от потока?', startMs: 0, endMs: 2000 }, true)
      expect(c.waiting?.text).toBe('Чем отличается процесс от потока?')
      expect(c.mayContinueWaiting('remote', 3000, 'и')).toBe(true)
      expect(c.mayContinueWaiting('user', 3000, 'и')).toBe(false)
      c.dismissCandidate(c.waiting!.questionId)
      expect(c.waiting).toBeNull()
      expect(c.mayContinueWaiting('remote', 3000, 'и')).toBe(false)
    })

    it('a monologue does not grow a waiting question without end or swallow the questions in it', () => {
      const c = answered()
      c.onUtterance(say(THREADS, 10_000, 12_000), true)
      const phrase = (i: number) => `И вот в нашем проекте мы используем много сервисов ${'абвгдежзик'[i % 10].repeat(5)}${i}`
      const texts: string[] = []
      let at = 12_500
      for (let i = 0; i < 240; i++, at += 5000) {
        c.onUtterance(say(i % 60 === 59 ? `Каким образом настроен ${'лмнопрстуф'[Math.floor(i / 60)].repeat(6)} в проекте?` : phrase(i), at, at + 4500), true)
        texts.push(...c.candidates.map((x) => x.text))
      }
      expect(Math.max(...texts.map((x) => x.length))).toBeLessThanOrEqual(DEFAULT_COORDINATOR.maxChars)
      expect(c.candidates).toHaveLength(3)
      for (const [i, x] of c.candidates.entries()) expect(x.text.startsWith(`Каким образом настроен ${'мно'[i].repeat(6)} в проекте?`)).toBe(true)
      const m = c.manual('hotkey')
      expect(m.type === 'new' && m.question.text.length).toBeLessThanOrEqual(1200)
    })

    it('a waiting question stops growing by length and by time', () => {
      const long = answered()
      long.onUtterance(say(THREADS, 10_000, 12_000), true)
      const rest = 'и ещё '.repeat(170)
      expect(long.onUtterance(say(rest, 13_000, 15_000), true).type).toBe('ignore')
      expect(long.mayContinueWaiting('remote', 13_000, rest)).toBe(true)

      const old = answered()
      old.onUtterance(say(THREADS, 10_000, 60_000), true)
      expect(old.mayContinueWaiting('remote', 61_000, 'и')).toBe(true)
      expect(old.onUtterance(say('и какие бывают планировщики задач', 61_000, 70_001), true).type).toBe('ignore')
      expect(old.onUtterance(say('и какие бывают планировщики задач', 61_000, 70_000), true).type).toBe('candidate')
      expect(old.mayContinueWaiting('remote', 71_000, 'и')).toBe(false)
    })

    it('the active question does not grow without end either', () => {
      const c = coord()
      c.onUtterance(say(GC, 0, 2000))
      for (let i = 0; i < 60; i++) c.onUtterance(say(`и ещё про ${'абвгдежзик'[i % 10].repeat(5)}${i} расскажите нам`, 2500 + i * 5000, 7000 + i * 5000))
      expect(c.active?.text.startsWith(`${GC} и ещё про`)).toBe(true)
      expect(c.active!.endMs - c.active!.startMs).toBeLessThanOrEqual(60_000)
      const why = c.onUtterance(say('А почему именно так?', c.active!.endMs + 20_000, c.active!.endMs + 22_000))
      expect(why.type === 'new' && why.question.text).toBe('А почему именно так?')
    })

    it('a new question drops candidates heard before it', () => {
      const c = coord()
      c.onUtterance(say('чем занимались', 0, 1000))
      expect(c.candidates).toHaveLength(1)
      c.onUtterance(say(GC, 20_000, 22_000))
      expect(c.candidates).toHaveLength(0)
    })
  })

  it('answer-now with nothing heard reports it instead of inventing a question', () => {
    expect(coord().manual('hotkey').type).toBe('ignore')
  })
})

describe('AnswerBoard × coordinator: 1000 synthetic turn transitions', () => {
  it('never lets an answer for a stale (question, revision) become visible', () => {
    let seed = 42
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31
    const c = coord()
    const board = new AnswerBoard()
    const topics = ['mutex', 'garbage collection', 'REST idempotency', 'CAP theorem', 'Kubernetes pods', 'database indexes', 'event loop', 'TCP handshake']
    const inflight: AnswerEvent[] = []
    let t = 0
    let violations = 0
    let newQs = 0
    let revisions = 0
    let dups = 0
    for (let step = 0; step < 1000; step++) {
      t += 500 + Math.floor(rnd() * 6000)
      const r = rnd()
      let dec
      if (r < 0.35) {
        dec = c.onUtterance({
          source: 'remote',
          text: `Can you explain ${topics[Math.floor(rnd() * topics.length)]} in detail number ${step}?`,
          startMs: t,
          endMs: t + 1500
        })
      } else if (r < 0.5 && c.active) {
        dec = c.onUtterance({ source: 'remote', text: c.active.text, startMs: t, endMs: t + 1500 })
      } else if (r < 0.65 && c.active) {
        dec = c.onUtterance({ source: 'remote', text: 'And why is that important?', startMs: c.active.endMs + 1000, endMs: c.active.endMs + 2500 })
      } else {
        // deliver a late chunk from a random earlier request
        const ev = inflight[Math.floor(rnd() * inflight.length)]
        if (ev) {
          const shown = board.apply({ ...ev, text: ev.text + '…' })
          const a = c.active
          if (shown && (!a || a.questionId !== ev.questionId || a.revision !== ev.revision)) violations++
        }
        continue
      }
      if (dec.type === 'new' || dec.type === 'revise') {
        dec.type === 'new' ? newQs++ : revisions++
        board.setActive(dec.question.questionId, dec.question.revision)
        const ev: AnswerEvent = {
          sessionId: 's',
          questionId: dec.question.questionId,
          revision: dec.question.revision,
          answerId: id(),
          kind: 'say',
          provider: 'p',
          model: 'm',
          promptPreset: 'x',
          text: '',
          status: 'streaming',
          firstTokenMs: null,
          latencyMs: null,
          usage: null,
          usageCostUsd: null,
          error: null
        }
        board.claim('say', ev.answerId)
        inflight.push(ev)
      }
      if (dec.type === 'duplicate') dups++
      for (const shown of Object.values(board.answers)) {
        if (shown && !c.isCurrent(shown.questionId, shown.revision)) violations++
      }
    }
    expect(violations).toBe(0)
    expect(newQs).toBeGreaterThan(50)
    expect(revisions).toBeGreaterThan(20)
    expect(dups).toBeGreaterThan(20)
  })
})
