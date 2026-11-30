import { t, tk } from '@shared/i18n'
import { useEffect, useState } from 'react'
import type { ModelInfo, ModelRole, ProviderConfig, ProviderPreset } from '@shared/types'
import { api, isMac, type PresetInfo, type ProviderTestReport } from '../../lib/api'
import { useAsync } from '../../lib/hooks'
import type { Ctx } from '../App'
import { ErrorText, Toggle } from '../ui'

const ROLE_LABEL: Record<ModelRole, string> = {
  quick_answer: tk('Быстрый ответ (Say it, тезисы)'),
  deep_answer: tk('Подробный ответ'),
  vision: tk('Снимки экрана (vision)'),
  classification: tk('Классификация'),
  post_session_summary: tk('Итог встречи')
}

type ClaudeState = Awaited<ReturnType<typeof api.claude.status>>

function ClaudeLogin() {
  const [st, setSt] = useState<ClaudeState | null>(null)
  const [waiting, setWaiting] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const refresh = () => api.claude.status().then(setSt, (e: Error) => setErr(e.message))
  useEffect(() => {
    void refresh()
  }, [])
  // The login finishes in the browser, so the status is polled until it does.
  useEffect(() => {
    if (!waiting || st?.loggedIn) return
    const timer = window.setInterval(() => void refresh(), 2500)
    const stop = window.setTimeout(() => setWaiting(false), 5 * 60_000)
    return () => {
      clearInterval(timer)
      clearTimeout(stop)
    }
  }, [waiting, st?.loggedIn])

  const login = async () => {
    setErr(null)
    try {
      await api.claude.login()
      setWaiting(true)
    } catch (e) {
      setErr((e as Error).message)
    }
  }

  return (
    <div className="banner small col" style={{ gap: 8 }}>
      {!st ? (
        <span className="muted">{t('Проверяю Claude Code…')}</span>
      ) : !st.installed ? (
        <span>
          {t('Нужен Claude Code. Установите в Терминале:')} <span className="mono">brew install --cask claude-code</span>
          {t(', затем нажмите «Обновить».')}
        </span>
      ) : st.loggedIn ? (
        <span>
          <span className="dot ok" style={{ display: 'inline-block', marginRight: 6 }} />
          {st.account ? t('Вход выполнен: {account}.', { account: st.plan ? `${st.account} (${st.plan})` : st.account }) : t('Вход выполнен.')}{' '}
          {t('Запросы идут из вашей подписки Claude.')}
        </span>
      ) : (
        <span>
          <span className="dot warn" style={{ display: 'inline-block', marginRight: 6 }} />
          {waiting ? t('Жду входа — завершите его в браузере (окно Терминала откроется само)…') : t('Не выполнен вход в Claude.')}
        </span>
      )}
      <div className="row">
        {st?.installed && !st.loggedIn && (
          <button className="btn sm primary" onClick={() => void login()}>
            {t('Войти через браузер')}
          </button>
        )}
        <button className="btn sm" onClick={() => void refresh()}>
          {t('Обновить')}
        </button>
      </div>
      <ErrorText text={err} />
    </div>
  )
}

export function ProviderForm({
  presets,
  initial,
  onSaved,
  onCancel
}: {
  presets: Record<ProviderPreset, PresetInfo>
  initial?: ProviderConfig
  onSaved: (p: ProviderConfig) => void
  onCancel?: () => void
}) {
  const [preset, setPreset] = useState<ProviderPreset>(initial?.preset ?? 'ollama')
  const [label, setLabel] = useState(initial?.label ?? t(presets.ollama.label))
  const [baseUrl, setBaseUrl] = useState(initial?.baseUrl ?? presets.ollama.baseUrl)
  const [key, setKey] = useState('')
  const [allowFallback, setAllowFallback] = useState(initial?.allowFallback ?? false)
  const [timeoutMs, setTimeoutMs] = useState(initial?.timeoutMs ?? 12000)
  const [err, setErr] = useState<string | null>(null)
  const [warn, setWarn] = useState<string | null>(null)
  const info = presets[preset]

  const pick = (p: ProviderPreset) => {
    setPreset(p)
    setLabel(t(presets[p].label))
    setBaseUrl(presets[p].baseUrl)
    // Claude Code needs a few seconds to start before its first token.
    setTimeoutMs(p === 'ollama' || p === 'lmstudio' || p === 'custom' || p === 'claude-sub' ? 30000 : 12000)
  }

  const save = async () => {
    setErr(null)
    try {
      const r = await api.providers.upsert(
        { id: initial?.id ?? '', label, preset, protocol: 'openai', baseUrl: baseUrl.trim(), hasKey: false, allowFallback, timeoutMs },
        key || null
      )
      setWarn(r.warning)
      setKey('')
      onSaved(r.provider)
    } catch (e) {
      setErr((e as Error).message)
    }
  }

  return (
    <div className="col">
      <div className="preset-grid">
        {(Object.keys(presets) as ProviderPreset[]).map((p) => (
          <button key={p} className={`preset ${preset === p ? 'on' : ''}`} onClick={() => pick(p)} disabled={!!initial}>
            <b>{t(presets[p].label)}</b>
            <span className="small muted">{presets[p].needsKey ? t('нужен ключ') : t('без ключа')}</span>
          </button>
        ))}
      </div>
      <div className="small muted">{t(info.note)}</div>
      {info.login === 'claude' && <ClaudeLogin />}
      <div className="grid2">
        <label className="field">
          <span>{t('Название')}</span>
          <input className="input" value={label} onChange={(e) => setLabel(e.target.value)} />
        </label>
        {!info.login && (
          <>
            <label className="field">
              <span>{t('Адрес API')}</span>
              <input className="input mono" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} />
            </label>
            <label className="field">
              <span>
                {t('API-ключ')}{' '}
                {initial?.hasKey
                  ? (initial.keyCount ?? 1) > 1
                    ? t('(сохранено ключей: {n} — введите новые, чтобы заменить весь список)', { n: initial.keyCount ?? 1 })
                    : t('(сохранён — введите новый, чтобы заменить)')
                  : info.needsKey
                    ? ''
                    : t('(не обязателен)')}{' '}
                {info.keyUrl && (
                  <a href="#" onClick={() => void api.open(info.keyUrl!)}>
                    {t('где взять')}
                  </a>
                )}
              </span>
              {/* Several keys, one per line, make a pool. A textarea can't mask input, so CSS hides the keys until focus. */}
              <textarea
                className="input mono key-input"
                rows={Math.min(5, Math.max(1, key.split('\n').length))}
                autoComplete="off"
                spellCheck={false}
                value={key}
                onChange={(e) => setKey(e.target.value)}
                placeholder={initial?.hasKey ? '••••••••' : ''}
              />
            </label>
          </>
        )}
        <label className="field">
          <span>{t('Ждать первый токен, мс')}</span>
          <input className="input" type="number" min={2000} step={1000} value={timeoutMs} onChange={(e) => setTimeoutMs(Number(e.target.value))} />
        </label>
      </div>
      <Toggle
        on={allowFallback}
        onChange={setAllowFallback}
        label={t('Разрешить как запасной')}
        hint={t('Если основной провайдер недоступен (429/5xx/таймаут), запрос можно отправить сюда. Без этой галочки данные сюда не попадут.')}
      />
      <div className="small muted" hidden={!!info.login}>
        {isMac
          ? t('Ключ шифруется macOS (Связка ключей) и не попадает в настройки, логи и экспорт.')
          : t('Ключ шифруется Windows (DPAPI) и не попадает в настройки, логи и экспорт.')}{' '}
        {t('Несколько ключей — по одному в строке: запросы идут по очереди, а ключ, упёршийся в лимит (429), баланс или отказ, временно пропускается.')}
      </div>
      <ErrorText text={err} />
      {warn && <div className="banner warn small">{warn}</div>}
      <div className="row">
        <button className="btn primary" onClick={() => void save()} disabled={!baseUrl.trim() || (info.needsKey && !key && !initial?.hasKey)}>
          {t('Сохранить')}
        </button>
        {onCancel && (
          <button className="btn ghost" onClick={onCancel}>
            {t('Отмена')}
          </button>
        )}
      </div>
    </div>
  )
}

export function ModelSelect({ providerId, value, onChange }: { providerId: string; value: string; onChange: (m: string) => void }) {
  const [models, setModels] = useState<ModelInfo[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [manual, setManual] = useState(false)
  const load = async (refresh: boolean) => {
    setErr(null)
    try {
      setModels(await api.providers.models(providerId, refresh))
    } catch (e) {
      setErr((e as Error).message)
      setModels([])
    }
  }
  useEffect(() => {
    void load(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [providerId])

  const known = models?.some((m) => m.id === value)
  return (
    <div className="col" style={{ gap: 4 }}>
      <div className="row">
        {manual || (models && !models.length) ? (
          <input className="input mono grow" placeholder={t('ID модели')} value={value} onChange={(e) => onChange(e.target.value)} />
        ) : (
          <select className="input grow" value={known ? value : ''} onChange={(e) => onChange(e.target.value)}>
            <option value="">{models ? t('— выберите модель —') : t('загрузка…')}</option>
            {models?.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label && m.label !== m.id ? `${m.label} (${m.id})` : m.id}
                {m.vision === true ? ' · vision' : ''}
              </option>
            ))}
          </select>
        )}
        <button className="btn sm" title={t('Обновить список из API')} onClick={() => void load(true)}>
          ↻
        </button>
        <button className="btn sm ghost" onClick={() => setManual((v) => !v)}>
          {manual ? t('список') : t('вручную')}
        </button>
      </div>
      {err && (
        <div className="small" style={{ color: 'var(--err)' }}>
          {err}
        </div>
      )}
    </div>
  )
}

export function TestResult({ r }: { r: ProviderTestReport | null }) {
  if (!r) return null
  return (
    <div className="col small" style={{ gap: 3 }}>
      <div>
        <span className={`dot ${r.models.ok ? 'ok' : 'error'}`} style={{ display: 'inline-block', marginRight: 6 }} />
        {t('Соединение:')}{' '}
        {r.models.ok
          ? t('ок, {models} моделей, {latencyMs} мс', { models: r.models.models, latencyMs: r.models.latencyMs })
          : `${r.models.error.message}${r.models.error.detail ? ` — ${r.models.error.detail}` : ''}`}
      </div>
      {r.text && (
        <div>
          <span className={`dot ${r.text.ok ? 'ok' : 'error'}`} style={{ display: 'inline-block', marginRight: 6 }} />
          {t('Текст:')} {r.text.ok ? t('ок, первый токен {ms} мс («{sample}»)', { ms: r.text.ms, sample: r.text.sample }) : r.text.error}
        </div>
      )}
      {r.vision && (
        <div>
          <span className={`dot ${r.vision.ok ? 'ok' : 'warn'}`} style={{ display: 'inline-block', marginRight: 6 }} />
          {t('Изображение:')} {r.vision.ok ? t('ок, модель видит картинки') : t('нет — {error}. Для снимков будет локальный OCR.', { error: r.vision.error })}
        </div>
      )}
    </div>
  )
}

export function RoleRow({ ctx, role, providers }: { ctx: Ctx; role: ModelRole; providers: ProviderConfig[] }) {
  const cur = ctx.settings.roles[role]
  const [test, setTest] = useState<ProviderTestReport | null>(null)
  const [busy, setBusy] = useState(false)
  const set = (providerId: string, model: string) => void ctx.patch({ roles: { [role]: providerId ? { providerId, model } : null } })
  return (
    <div className="role-row col" style={{ gap: 6 }}>
      <div className="row">
        <b className="grow">{t(ROLE_LABEL[role])}</b>
        {cur?.model && (
          <button
            className="btn sm"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              setTest(null)
              try {
                setTest(await api.providers.test(cur.providerId, cur.model))
              } finally {
                setBusy(false)
              }
            }}
          >
            {busy ? t('Проверяю…') : t('Проверить соединение')}
          </button>
        )}
      </div>
      <div className="row">
        <select className="input" style={{ width: 240 }} value={cur?.providerId ?? ''} onChange={(e) => set(e.target.value, '')}>
          <option value="">{t('— не использовать —')}</option>
          {providers.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
        {cur?.providerId && (
          <div className="grow">
            <ModelSelect providerId={cur.providerId} value={cur.model} onChange={(m) => set(cur.providerId, m)} />
          </div>
        )}
      </div>
      <TestResult r={test} />
    </div>
  )
}

export function ProvidersTab({ ctx }: { ctx: Ctx }) {
  const [providers, reload] = useAsync(() => api.providers.list(), [])
  const [editing, setEditing] = useState<ProviderConfig | 'new' | null>(null)

  return (
    <div className="col" style={{ gap: 16 }}>
      <section className="card col">
        <div className="row between">
          <h2>{t('Подключённые провайдеры')}</h2>
          <button className="btn" onClick={() => setEditing('new')}>
            {t('+ Добавить')}
          </button>
        </div>
        {editing && (
          <div className="card" style={{ background: 'var(--surface-2)' }}>
            <ProviderForm
              presets={ctx.init.presets}
              initial={editing === 'new' ? undefined : editing}
              onSaved={() => {
                setEditing(null)
                reload()
              }}
              onCancel={() => setEditing(null)}
            />
          </div>
        )}
        {providers?.map((p) => (
          <div key={p.id} className="row prov-row">
            <span className={`chip ${/127\.0\.0\.1|localhost/.test(p.baseUrl) ? '' : 'accent'}`}>
              {/127\.0\.0\.1|localhost/.test(p.baseUrl) ? t('локально') : t('облако')}
            </span>
            <b>{p.label}</b>
            <span className="faint mono small grow">{p.baseUrl}</span>
            {p.hasKey && <span className="chip">{isMac ? t('ключ зашифрован') : t('ключ в DPAPI')}</span>}
            {(p.keyCount ?? 0) > 1 && <span className="chip">{t('пул: {n} ключей', { n: p.keyCount ?? 0 })}</span>}
            {p.allowFallback && <span className="chip">{t('запасной')}</span>}
            <button className="btn sm" onClick={() => setEditing(p)}>
              {t('Изменить')}
            </button>
            <button
              className="btn sm danger"
              onClick={async () => {
                await api.providers.remove(p.id)
                reload()
              }}
            >
              {t('Удалить')}
            </button>
          </div>
        ))}
        {providers && !providers.length && !editing && <div className="muted small">{t('Пока нет. Для работы без интернета выберите Ollama.')}</div>}
      </section>

      {!!providers?.length && (
        <section className="card col" style={{ gap: 16 }}>
          <h2>{t('Какая модель за что отвечает')}</h2>
          <div className="small muted">{t('Список моделей берётся из API провайдера. Новую модель можно вписать вручную.')}</div>
          {(['quick_answer', 'deep_answer', 'vision'] as ModelRole[]).map((r) => (
            <RoleRow key={r} ctx={ctx} role={r} providers={providers} />
          ))}
        </section>
      )}
    </div>
  )
}
