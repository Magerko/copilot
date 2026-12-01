import { t, tk } from '@shared/i18n'
import { useState } from 'react'
import { SHORTCUT_LABEL } from '@shared/shortcuts'
import type { AppSnapshot, AsrStatus, DiagReport, ShortcutAction, ShortcutResult } from '@shared/types'
import { api, isMac } from '../../lib/api'
import { useAsync } from '../../lib/hooks'
import { pretty, toAccelerator } from '../../lib/keys'
import type { Ctx } from '../App'
import { ErrorText, fmtDate, ReportActions, Section, Toggle, UiLangSelect } from '../ui'
import { AudioTab } from './AudioTab'
import { ProvidersTab } from './Providers'

const TABS = [
  ['providers', tk('Провайдеры')],
  ['audio', tk('Речь и звук')],
  ['overlay', tk('Подсказки')],
  ['shortcuts', tk('Горячие клавиши')],
  ['privacy', tk('Приватность')],
  ['usage', tk('Расходы')],
  ['diagnostics', tk('Диагностика')]
] as const

export function SettingsPage({ ctx, snap, asr, tab }: { ctx: Ctx; snap: AppSnapshot; asr: AsrStatus | null; tab?: string }) {
  const [cur, setCur] = useState<string>(tab ?? 'providers')
  return (
    <div className="page col" style={{ gap: 16 }}>
      <h1>{t('Настройки')}</h1>
      <nav className="tabs">
        {TABS.map(([id, label]) => (
          <button key={id} className={cur === id ? 'on' : ''} onClick={() => setCur(id)}>
            {t(label)}
          </button>
        ))}
      </nav>
      {cur === 'providers' && <ProvidersTab ctx={ctx} />}
      {cur === 'audio' && <AudioTab ctx={ctx} asr={asr} />}
      {cur === 'overlay' && <OverlayTab ctx={ctx} snap={snap} />}
      {cur === 'shortcuts' && <ShortcutsTab ctx={ctx} />}
      {cur === 'privacy' && <PrivacyTab ctx={ctx} />}
      {cur === 'usage' && <UsageTab ctx={ctx} snap={snap} />}
      {cur === 'diagnostics' && <DiagnosticsTab />}
    </div>
  )
}

function OverlayTab({ ctx, snap }: { ctx: Ctx; snap: AppSnapshot }) {
  const o = ctx.settings.overlay
  return (
    <div className="col" style={{ gap: 16 }}>
      <Section
        title={t('Окно подсказок')}
        aside={
          <button className="btn sm" onClick={() => void api.overlay.toggle()}>
            {t('Показать / скрыть')}
          </button>
        }
      >
        <div className="grid2">
          <label className="field">
            <span>{t('Непрозрачность фона: {v}%', { v: Math.round(o.opacity * 100) })}</span>
            <input
              type="range"
              min={0.15}
              max={1}
              step={0.02}
              value={o.opacity}
              onChange={(e) => void ctx.patch({ overlay: { opacity: Number(e.target.value) } })}
            />
            <span className="small faint">{t('Фон окна подсказок просвечивает, текст остаётся чётким. 100% — непрозрачный.')}</span>
          </label>
          <label className="field">
            <span>{t('Размер шрифта: {v}%', { v: Math.round(o.fontScale * 100) })}</span>
            <input
              type="range"
              min={0.8}
              max={1.8}
              step={0.05}
              value={o.fontScale}
              onChange={(e) => void ctx.patch({ overlay: { fontScale: Number(e.target.value) } })}
            />
          </label>
          <label className="field">
            <span>{t('Тема')}</span>
            <select className="input" value={o.theme} onChange={(e) => void ctx.patch({ overlay: { theme: e.target.value as 'dark' | 'light' } })}>
              <option value="dark">{t('Тёмная')}</option>
              <option value="light">{t('Светлая')}</option>
            </select>
          </label>
          <label className="field">
            <span>{t('Язык интерфейса')}</span>
            <UiLangSelect value={ctx.settings.uiLang} onChange={(l) => void ctx.patch({ uiLang: l })} />
          </label>
        </div>
        <Toggle on={o.pinned} onChange={(v) => void ctx.patch({ overlay: { pinned: v } })} label={t('Поверх всех окон')} />
        <Toggle
          on={ctx.settings.autoAnswer}
          onChange={(v) => void ctx.patch({ autoAnswer: v })}
          label={t('Отвечать автоматически на распознанный вопрос')}
          hint={t(
            'Выключено — ответ по кнопке/горячей клавише: дешевле и предсказуемее. Сомнительные реплики всегда показываются как «Возможный вопрос» без генерации.'
          )}
        />
        <div className="small muted">
          {t('Окно перетаскивается за верхнюю полосу и меняет размер за края. Положение и монитор запоминаются. Окно никогда не забирает фокус клавиатуры.')}
        </div>
      </Section>

      <Section title={t('Защита от демонстрации экрана')}>
        <Toggle
          on={o.protect}
          onChange={(v) => void ctx.patch({ overlay: { protect: v } })}
          label={t('Скрывать окно подсказок из захвата экрана')}
          hint={t('Статус: {label}', { label: snap.status.protection.label })}
        />
        <div className="banner small">
          {isMac
            ? t('Это системный флаг macOS (NSWindowSharingNone), и программы на ScreenCaptureKit могут его не учитывать. Он')
            : t('Это системный флаг Windows (SetWindowDisplayAffinity, WDA_EXCLUDEFROMCAPTURE). Он')}{' '}
          <b>{t('не гарантирует')}</b>{' '}
          {t('невидимость: разные программы захватывают экран по-разному, и мы не обходим средства контроля. Режим тренировки работает полноценно без него.')}
        </div>
        <div className="col small">
          <b>{t('Как проверить у себя (2 минуты):')}</b>
          <ol style={{ margin: 0, paddingLeft: 18 }}>
            <li>{t('Откройте подсказки (оверлей) поверх окна.')}</li>
            <li>{t('Начните демонстрацию экрана в Zoom/Meet/Teams или OBS.')}</li>
            <li>{t('Посмотрите на результат со второго устройства/второго аккаунта или в окне предпросмотра OBS.')}</li>
            <li>{t('Оверлей не виден — защита работает для этого способа захвата. Виден — не полагайтесь на неё.')}</li>
          </ol>
          <div className="faint">
            {isMac
              ? t('На macOS ни один способ захвата нами не проверен — проверьте сами по шагам выше.')
              : t(
                  'Проверено автоматически: захват экрана Chromium (Electron desktopCapturer) — окно исключается. Не проверено: Zoom, Teams, Meet, OBS Game/Window Capture, RDP — проверьте сами по шагам выше.'
                )}
          </div>
        </div>
        <Toggle
          on={ctx.settings.window.protectFromCapture}
          onChange={(v) => void ctx.patch({ window: { protectFromCapture: v } })}
          label={t('Скрывать из захвата и главное окно, и выбор области')}
          hint={
            isMac
              ? t(
                  'Тот же системный флаг. Если на звонке попросят показать экран, окна Copilot могут не попасть в поток — но вы их видите. Не гарантия: зависит от программы захвата.'
                )
              : t(
                  'Тот же флаг Windows. Если на звонке попросят показать экран, окна Copilot не попадут в поток — но вы их видите. Не гарантия: зависит от программы захвата.'
                )
          }
        />
      </Section>

      <Section title={t('Окно и трей')}>
        {isMac && (
          <Toggle
            on={ctx.settings.window.hideDock}
            onChange={(v) => void ctx.patch({ window: { hideDock: v } })}
            label={t('Не показывать значок в Доке')}
            hint={t(
              'Copilot пропадает из Дока и из ⌘Tab, но продолжает работать. Главное окно открывается через значок в строке меню. Когда значок возвращается, macOS ненадолго делает Copilot активным.'
            )}
          />
        )}
        <Toggle
          on={ctx.settings.window.minimizeToTray}
          onChange={(v) => void ctx.patch({ window: { minimizeToTray: v } })}
          label={t('Сворачивать в трей при закрытии и сворачивании')}
          hint={t('Окно прячется в значок рядом с часами, приложение и сессия продолжают работать. Полный выход — через меню значка в трее.')}
        />
        <Toggle
          on={ctx.settings.window.panicQuits}
          onChange={(v) => void ctx.patch({ window: { panicQuits: v } })}
          label={t('Аварийная остановка полностью закрывает приложение')}
          hint={t(
            'По умолчанию аварийная остановка только глушит захват и прячет подсказки, а приложение остаётся в трее. С этой опцией — приложение полностью завершается (процесса не остаётся).'
          )}
        />
      </Section>
    </div>
  )
}

function shortcutProblem(accel: string, r: Exclude<ShortcutResult, { ok: true }>): string {
  const keys = pretty(accel)
  if (r.reason === 'duplicate' && r.other) return t('Сочетание {keys} уже назначено на «{action}». Выберите другое.', { keys, action: t(SHORTCUT_LABEL[r.other]) })
  if (r.reason === 'busy') return t('Сочетание {keys} занято системой или другой программой, прежняя клавиша осталась. Выберите другое.', { keys })
  return t('Сочетание {keys} нельзя использовать как глобальное, прежняя клавиша осталась. Выберите другое.', { keys })
}

function ShortcutsTab({ ctx }: { ctx: Ctx }) {
  const [rec, setRec] = useState<ShortcutAction | null>(null)
  const [recError, setRecError] = useState<string | null>(null)
  const [diag] = useAsync(() => api.diagnostics(), [ctx.settings.shortcuts])
  const conflicts = diag?.checks.find((c) => c.id === 'shortcuts')
  return (
    <Section title={t('Глобальные горячие клавиши')}>
      <div className="small muted">
        {isMac
          ? t('Работают из любой программы (IDE, Zoom, OBS) и не перехватывают остальной ввод. Нажмите «Изменить», затем сочетание с ⌃, ⌥, ⇧ или ⌘.')
          : t('Работают из любой программы (IDE, Zoom, OBS) и не перехватывают остальной ввод. Нажмите «Изменить», затем сочетание с Ctrl/Alt/Shift.')}
      </div>
      {recError && <div className="banner warn small">{recError}</div>}
      {conflicts && <div className={`banner small ${conflicts.ok ? 'ok' : 'warn'}`}>{conflicts.detail}</div>}
      <div className="col" style={{ gap: 6 }}>
        {(Object.keys(SHORTCUT_LABEL) as ShortcutAction[]).filter((a) => isMac || a !== 'toggleDock').map((a) => (
          <div key={a} className="row">
            <span className="grow">{t(SHORTCUT_LABEL[a])}</span>
            {rec === a ? (
              <input
                className="input"
                style={{ width: 220 }}
                autoFocus
                readOnly
                placeholder={t('Нажмите сочетание…')}
                onBlur={() => {
                  setRec(null)
                  setRecError(null)
                }}
                onKeyDown={(e) => {
                  e.preventDefault()
                  if (e.key === 'Escape') {
                    setRec(null)
                    setRecError(null)
                    return
                  }
                  const acc = toAccelerator(e.nativeEvent)
                  if (!acc) return
                  void api.setShortcut(a, acc).then((r) => {
                    if (r.ok) {
                      setRec(null)
                      setRecError(null)
                    } else setRecError(shortcutProblem(acc, r))
                  })
                }}
              />
            ) : (
              <kbd style={{ minWidth: 160, textAlign: 'center' }}>{pretty(ctx.settings.shortcuts[a])}</kbd>
            )}
            <button className="btn sm" onClick={() => setRec(a)}>
              {t('Изменить')}
            </button>
          </div>
        ))}
      </div>
    </Section>
  )
}

function PrivacyTab({ ctx }: { ctx: Ctx }) {
  const c = ctx.settings.consent
  const set = (k: keyof typeof c, v: boolean) => void ctx.patch({ consent: { [k]: v, acceptedAt: Date.now() } })
  const [msg, setMsg] = useState<string | null>(null)
  return (
    <div className="col" style={{ gap: 16 }}>
      <Section title={t('Разрешения')}>
        <Toggle on={c.mic} onChange={(v) => set('mic', v)} label={t('Захват микрофона')} />
        <Toggle on={c.system} onChange={(v) => set('system', v)} label={t('Захват системного звука (голос собеседника)')} />
        <Toggle
          on={c.screen}
          onChange={(v) => set('screen', v)}
          label={t('Снимки экрана по моей команде')}
          hint={t('Никогда не делаются автоматически и не отправляются без подтверждения.')}
        />
        <Toggle
          on={c.cloud}
          onChange={(v) => set('cloud', v)}
          label={t('Отправка текста облачным провайдерам')}
          hint={t('Нужно для OpenAI / Anthropic / Gemini / AnyModel. Для Ollama не требуется.')}
        />
        <Toggle on={c.history} onChange={(v) => set('history', v)} label={t('Сохранять историю сессий на этом компьютере')} />
        <div className="small muted">{t('Телеметрии нет: приложение ничего не отправляет своим разработчикам.')}</div>
      </Section>
      <Section title={t('Офлайн-режим')}>
        <Toggle
          on={ctx.settings.offline}
          onChange={(v) => void ctx.patch({ offline: v })}
          label={t('Работать без интернета')}
          hint={t('Блокирует все внешние адреса на уровне приложения. Работают только локальные модели (Ollama, LM Studio) и локальное распознавание.')}
        />
      </Section>
      <Section title={t('Данные')}>
        <div className="small">
          {t('История, транскрипты и индексы документов лежат в SQLite в')}{' '}
          <span className="mono">{isMac ? '~/Library/Application Support/copilot' : '%APPDATA%\\copilot'}</span>
          {isMac
            ? t('. Ключи — в отдельном файле, зашифрованном macOS (Связка ключей). Сырое аудио не сохраняется.')
            : t('. Ключи — в отдельном файле, зашифрованном Windows (DPAPI). Сырое аудио не сохраняется.')}
        </div>
        <div className="small muted">
          {t(
            'Важно: то, что приложение не шлёт данные своим серверам, не значит, что данные не уходят провайдеру модели. Облачный провайдер получает текст вопроса и выбранный контекст по своей политике данных.'
          )}
        </div>
        <div className="row">
          <button
            className="btn danger"
            onClick={async () => {
              await api.history.removeAll()
              setMsg(t('История и журнал диагностики удалены.'))
            }}
          >
            {t('Удалить всю историю')}
          </button>
          {msg && <span className="small">{msg}</span>}
        </div>
        <div className="small muted">
          {t('Ответственность за допустимость записи и AI-подсказок в конкретном интервью/встрече — на пользователе. Сообщайте участникам о записи.')}
        </div>
      </Section>
    </div>
  )
}

function UsageTab({ ctx, snap }: { ctx: Ctx; snap: AppSnapshot }) {
  const b = ctx.settings.budget
  const roles = Object.values(ctx.settings.roles).filter(Boolean) as { providerId: string; model: string }[]
  const uniq = [...new Map(roles.map((r) => [`${r.providerId}/${r.model}`, r])).values()]
  const num = (v: string) => (v.trim() === '' ? null : Number(v))
  return (
    <div className="col" style={{ gap: 16 }}>
      <Section title={t('Лимиты')}>
        <div className="grid2">
          <label className="field">
            <span>{t('Максимум $ за сессию (пусто — без лимита)')}</span>
            <input
              className="input"
              type="number"
              min={0}
              step={0.1}
              value={b.perSessionUsd ?? ''}
              onChange={(e) => void ctx.patch({ budget: { perSessionUsd: num(e.target.value) } })}
            />
          </label>
          <label className="field">
            <span>{t('Максимум $ в день')}</span>
            <input
              className="input"
              type="number"
              min={0}
              step={0.5}
              value={b.perDayUsd ?? ''}
              onChange={(e) => void ctx.patch({ budget: { perDayUsd: num(e.target.value) } })}
            />
          </label>
          <label className="field">
            <span>{t('Запросов в минуту')}</span>
            <input
              className="input"
              type="number"
              min={1}
              value={b.requestsPerMinute}
              onChange={(e) => void ctx.patch({ budget: { requestsPerMinute: Number(e.target.value) } })}
            />
          </label>
          <label className="field">
            <span>{t('Одновременных запросов')}</span>
            <input
              className="input"
              type="number"
              min={1}
              max={6}
              value={b.maxConcurrent}
              onChange={(e) => void ctx.patch({ budget: { maxConcurrent: Number(e.target.value) } })}
            />
          </label>
        </div>
        <div className="small muted">
          {t(
            'При достижении лимита платные запросы останавливаются до вашего подтверждения. Провайдер сам не переключается. Локальные модели лимитом $ не ограничиваются.'
          )}
        </div>
      </Section>
      <Section title={t('Цены моделей')}>
        <div className="small muted">
          {t('Цены меняются — впишите актуальные с сайта провайдера ($ за 1 млн токенов). Без цены расход показывается как «Цена неизвестна», а не $0.')}
        </div>
        {uniq.map((r) => {
          const key = `${r.providerId}/${r.model}`
          const p = ctx.settings.pricing[key]
          return (
            <div key={key} className="row">
              <span className="grow mono small">{r.model}</span>
              <input
                className="input"
                style={{ width: 120 }}
                type="number"
                min={0}
                step={0.01}
                placeholder={t('вход')}
                value={p?.inputPerMTok ?? ''}
                onChange={(e) => void ctx.patch({ pricing: { [key]: { inputPerMTok: Number(e.target.value), outputPerMTok: p?.outputPerMTok ?? 0 } } })}
              />
              <input
                className="input"
                style={{ width: 120 }}
                type="number"
                min={0}
                step={0.01}
                placeholder={t('выход')}
                value={p?.outputPerMTok ?? ''}
                onChange={(e) => void ctx.patch({ pricing: { [key]: { inputPerMTok: p?.inputPerMTok ?? 0, outputPerMTok: Number(e.target.value) } } })}
              />
            </div>
          )
        })}
        {!uniq.length && <div className="muted small">{t('Сначала выберите модели на вкладке «Провайдеры».')}</div>}
      </Section>
      <Section title={t('Текущая сессия')}>
        <div className="small">
          {t('Запросов: {requests} · расход: {usd}', { requests: snap.cost.requests, usd: snap.cost.usd == null ? '—' : `$${snap.cost.usd.toFixed(4)}` })}
          {snap.cost.unknownPriced > 0 && t(' · без цены: {unknownPriced}', { unknownPriced: snap.cost.unknownPriced })}
        </div>
      </Section>
    </div>
  )
}

function DiagnosticsTab() {
  const [rep, setRep] = useState<DiagReport | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [log, reloadLog] = useAsync(() => api.diagLog(), [])
  const run = async () => {
    setBusy(true)
    setErr(null)
    try {
      setRep(await api.diagnostics())
      reloadLog()
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="col" style={{ gap: 16 }}>
      <Section
        title={t('Проверка системы')}
        aside={
          <button className="btn primary" onClick={() => void run()} disabled={busy}>
            {busy ? t('Проверяю…') : t('Запустить проверку')}
          </button>
        }
      >
        <ErrorText text={err} />
        {rep?.checks.map((c) => (
          <div key={c.id} className="row" style={{ alignItems: 'flex-start' }}>
            <span className={`dot ${c.ok === true ? 'ok' : c.ok === false ? 'error' : 'warn'}`} style={{ marginTop: 6 }} />
            <div className="grow">
              <b>{c.label}</b>
              <div className="small muted">{c.detail}</div>
            </div>
            {c.id === 'ocr' && !c.ok && (
              <button
                className="btn sm"
                onClick={async () => {
                  try {
                    await api.installOcr()
                    await run()
                  } catch (e) {
                    setErr((e as Error).message)
                  }
                }}
              >
                {t('Установить OCR (≈10 МБ)')}
              </button>
            )}
          </div>
        ))}
        {!rep && (
          <div className="muted small">{t('Проверит ключи, распознавание, соединение с моделями, горячие клавиши, защиту окна, офлайн-режим и базу.')}</div>
        )}
        <ReportActions title={t('Проблема в Copilot')} />
      </Section>
      <Section title={t('Журнал (без ключей и текстов разговоров)')}>
        <div className="col mono small scroll" style={{ maxHeight: 280, gap: 2 }}>
          {log?.map((l, i) => (
            <div key={i}>
              <span className="faint">{fmtDate(l.at)}</span> {l.kind} {l.data.slice(0, 200)}
            </div>
          ))}
          {log && !log.length && <div className="muted">{t('Пусто')}</div>}
        </div>
      </Section>
    </div>
  )
}
