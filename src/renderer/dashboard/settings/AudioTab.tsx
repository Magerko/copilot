import { t, tk } from '@shared/i18n'
import { LOOPBACK_REASON } from '@shared/loopback'
import type { MediaAccessReport, PrivacyPane } from '@shared/media'
import { useEffect, useState } from 'react'
import type { AsrPreflightIssue, AsrStatus, EndOfSpeech, Lang, PlaybackDevice, Source } from '@shared/types'
import { api, isMac } from '../../lib/api'
import { probeLevel } from '../../lib/audio'
import type { Ctx } from '../App'
import { ErrorText, Meter, ReportActions, Toggle } from '../ui'

const WIN_ASR_OPTIONS = [
  { backend: 'cpu' as const, model: 'base', title: tk('Быстрый (процессор)'), size: tk('≈160 МБ'), note: tk('≈1 с на фразу на CPU. Подходит всем.') },
  {
    backend: 'cpu' as const,
    model: 'small',
    title: tk('Точнее (процессор)'),
    size: tk('≈500 МБ'),
    note: tk('≈2 с на фразу — медленнее, но лучше на акцентах.')
  },
  {
    backend: 'cuda' as const,
    model: 'turbo',
    title: tk('Максимум (видеокарта NVIDIA)'),
    size: tk('≈1.3 ГБ'),
    note: tk('≈0.1 с на фразу и лучшая точность. Первый запуск прогревается до 30 с.')
  }
]

// whisper.cpp runs on Metal whatever the backend is called, so I keep 'cpu' as the stored value and offer no CUDA.
const MAC_ASR_OPTIONS = [
  { backend: 'cpu' as const, model: 'base', title: tk('Быстрый'), size: tk('≈150 МБ'), note: tk('Самая лёгкая модель.') },
  { backend: 'cpu' as const, model: 'small', title: tk('Точнее'), size: tk('≈490 МБ'), note: tk('Медленнее, но лучше на акцентах.') },
  {
    backend: 'cpu' as const,
    model: 'turbo',
    title: tk('Максимум'),
    size: tk('≈580 МБ'),
    note: tk('Large v3 Turbo — лучшая точность. Первый запуск прогревается.')
  }
]

const ASR_OPTIONS = isMac ? MAC_ASR_OPTIONS : WIN_ASR_OPTIONS

export function AsrLangOptions() {
  return (
    <>
      <option value="ru">{t('Русский')}</option>
      <option value="uk">{t('Українська')}</option>
      <option value="en">English</option>
      <option value="cs">{t('Чешский (Čeština)')}</option>
      <option value="auto">{t('Смешанный — автоопределение (медленнее)')}</option>
    </>
  )
}

export function AnswerLangOptions() {
  return (
    <>
      <option value="auto">{t('Как в вопросе')}</option>
      <option value="ru">{t('Русский')}</option>
      <option value="uk">{t('Українська')}</option>
      <option value="en">English</option>
      <option value="cs">{t('Чешский (Čeština)')}</option>
    </>
  )
}

export function AsrInstaller({ ctx, asr }: { ctx: Ctx; asr: AsrStatus | null; compact?: boolean }) {
  const [nvidia, setNvidia] = useState<boolean | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [blocked, setBlocked] = useState<{ backend: 'cpu' | 'cuda'; model: string; issues: AsrPreflightIssue[] } | null>(null)
  const [warnings, setWarnings] = useState<AsrPreflightIssue[]>([])
  useEffect(() => {
    if (!isMac) void api.hasNvidia().then(setNvidia)
  }, [])
  const cur = ctx.settings.asr
  const dl = asr?.download

  const install = async (backend: 'cpu' | 'cuda', model: string, force = false) => {
    setErr(null)
    setBlocked(null)
    setWarnings([])
    setBusy(true)
    try {
      const r = await api.asr.install(backend, model, force)
      if (!r.ok) setBlocked({ backend, model, issues: r.blocked })
      else setWarnings(r.warnings)
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="col">
      {isMac && asr && !asr.binary && (
        <div className="small muted">
          {t('На macOS движок ставится отдельно, в Терминале:')} <code>brew install whisper-cpp</code>. {t('Модель приложение скачает само.')}
        </div>
      )}
      {cur.mode !== 'cloud' && cur.language === 'cs' && cur.backend === 'cpu' && cur.model === 'base' && (
        <div className="banner warn small">
          {t(
            'Для чешского языка на CPU модель Base часто ошибается. Выберите Small ниже или переключитесь на облачный STT (Groq whisper-large-v3-turbo) во вкладке «Речь и звук».'
          )}
        </div>
      )}
      <div className="asr-grid">
        {ASR_OPTIONS.map((o) => {
          const active = cur.backend === o.backend && cur.model === o.model
          const ready = active && asr?.binary && asr?.modelPresent
          const disabled = busy || (o.backend === 'cuda' && nvidia === false)
          return (
            <div key={o.model} className={`asr-opt ${active ? 'on' : ''}`}>
              <b>{t(o.title)}</b>
              <span className="small muted">{t(o.note)}</span>
              <span className="small faint">
                {t('Загрузка {size}', { size: t(o.size) })}
                {o.backend === 'cuda' && nvidia === false ? ` · ${t('NVIDIA не найдена')}` : ''}
              </span>
              <button className={`btn sm ${active ? '' : 'primary'}`} disabled={disabled || !!ready} onClick={() => void install(o.backend, o.model)}>
                {ready ? t('Установлено') : active ? t('Доустановить') : t('Установить и выбрать')}
              </button>
            </div>
          )
        })}
      </div>
      {dl && (
        <div className="col" style={{ gap: 4 }}>
          <div className="small">
            {t('Загрузка: {name} — {v} / {v2} МБ', {
              name: dl.name,
              v: Math.round(dl.received / 1048576),
              v2: dl.total ? Math.round(dl.total / 1048576) : '?'
            })}
          </div>
          <div className="meter">
            <i style={{ width: `${dl.total ? (dl.received / dl.total) * 100 : 5}%`, background: 'var(--info)' }} />
          </div>
          <div className="small faint">{t('Модели проверяются по SHA-256 после загрузки.')}</div>
        </div>
      )}
      {blocked ? (
        <div className="banner error small col" style={{ gap: 6 }}>
          <b>{t('Установка остановлена до загрузки модели — компьютер не прошёл проверку:')}</b>
          {blocked.issues.map((i) => (
            <div key={i.id}>• {i.message}</div>
          ))}
          <div className="row">
            <button className="btn sm" disabled={busy} onClick={() => void install(blocked.backend, blocked.model, true)}>
              {t('Всё равно установить')}
            </button>
          </div>
        </div>
      ) : (
        <ErrorText text={err ?? asr?.error ?? null} />
      )}
      {warnings.map((w) => (
        <div key={w.id} className="banner warn small">
          {w.message}
        </div>
      ))}
      {(blocked || err || asr?.error) && <ReportActions title={t('Распознавание речи не запускается')} />}
    </div>
  )
}

const PANE_LABEL: Record<PrivacyPane, string> = { microphone: tk('Микрофон'), screen: tk('Запись экрана и системного звука') }

function PrivacyButton({ pane }: { pane: PrivacyPane }) {
  return (
    <button className="btn sm" onClick={() => void api.media.openPrivacy(pane)}>
      {t('Открыть Системные настройки: {pane}', { pane: t(PANE_LABEL[pane]) })}
    </button>
  )
}

/** macOS gates the microphone and the system audio per app: what is missing, and a way to the right settings pane. */
function MacPermissions() {
  const [access, setAccess] = useState<MediaAccessReport | null>(null)
  useEffect(() => {
    const load = () => void api.media.access().then(setAccess, () => setAccess(null))
    load()
    window.addEventListener('focus', load)
    return () => window.removeEventListener('focus', load)
  }, [])
  if (!access?.gated) return null
  const missing = (['microphone', 'screen'] as const).filter((k) => access[k] !== 'granted' && access[k] !== 'not-determined')
  if (!missing.length) return null
  return (
    <div className="banner warn small col" style={{ gap: 6 }}>
      {missing.includes('microphone') && <span>{t('Нет доступа к микрофону: ваша речь не распознаётся.')}</span>}
      {missing.includes('screen') && (
        <span>{t('Нет доступа «Запись экрана и системного звука»: без него не слышен собеседник и не работают снимки экрана.')}</span>
      )}
      <span>{t('Включите Copilot в списке и перезапустите приложение.')}</span>
      <div className="row">
        {missing.map((k) => (
          <PrivacyButton key={k} pane={k} />
        ))}
      </div>
    </div>
  )
}

function Probe({ source, deviceId }: { source: Source; deviceId: string | null }) {
  const [level, setLevel] = useState(0)
  const [verdict, setVerdict] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const run = async () => {
    setBusy(true)
    setVerdict(null)
    try {
      const { max, fallback } = await probeLevel(source, deviceId, 4000, setLevel)
      const heard =
        max > 0.02
          ? t('Сигнал есть — всё слышно.')
          : max > 0.004
            ? t('Очень тихо — проверьте громкость.')
            : source === 'user'
              ? isMac
                ? t('Тишина. Проверьте выбранный микрофон и его громкость в Системных настройках → Звук.')
                : t('Тишина. Проверьте выбранный микрофон и его громкость в Windows.')
              : t('Тишина. Включите звук в звонке/видео во время проверки.')
      setVerdict(fallback ? `${t('Проверен весь звук Windows: {why}.', { why: t(LOOPBACK_REASON[fallback]) })} ${heard}` : heard)
    } catch (e) {
      setVerdict(t('Ошибка: {message}', { message: (e as Error).message }))
    } finally {
      setLevel(0)
      setBusy(false)
    }
  }
  return (
    <div className="col" style={{ gap: 6 }}>
      <div className="row">
        <button className="btn sm" onClick={() => void run()} disabled={busy}>
          {busy ? t('Слушаю 4 с…') : source === 'user' ? t('Слышит ли меня?') : t('Слышит ли собеседника?')}
        </button>
        <div className="grow">
          <Meter value={level} />
        </div>
      </div>
      {verdict && <div className="small">{verdict}</div>}
    </div>
  )
}

export function DeviceSettings({ ctx }: { ctx: Ctx }) {
  const [mics, setMics] = useState<MediaDeviceInfo[]>([])
  const [outputs, setOutputs] = useState<PlaybackDevice[]>([])
  const [outputError, setOutputError] = useState<string | null>(null)
  useEffect(() => {
    const load = () => {
      void navigator.mediaDevices
        .enumerateDevices()
        .then((d) => setMics(d.filter((x) => x.kind === 'audioinput')))
        .catch(() => setMics([]))
      if (isMac) return
      void api.systemAudio
        .devices()
        .then((devices) => {
          setOutputs(devices)
          setOutputError(null)
        })
        .catch((e) => setOutputError(e instanceof Error ? e.message : String(e)))
    }
    void navigator.mediaDevices
      .getUserMedia({ audio: true })
      .then((s) => s.getTracks().forEach((t) => t.stop()))
      .catch(() => {})
      .finally(load)
    navigator.mediaDevices.addEventListener('devicechange', load)
    return () => navigator.mediaDevices.removeEventListener('devicechange', load)
  }, [])
  const a = ctx.settings.audio
  const inputs = mics.filter((m) => m.deviceId && m.deviceId !== 'default' && m.deviceId !== 'communications')
  const devices = (
    <div className="grid2">
      <div className="col">
        <Toggle
          on={a.captureMic}
          onChange={(v) => void ctx.patch({ audio: { captureMic: v } })}
          label={t('Мой микрофон')}
          hint={t('Ваша речь — источник «user»')}
        />
        <select className="input" value={a.micDeviceId ?? ''} onChange={(e) => void ctx.patch({ audio: { micDeviceId: e.target.value || null } })}>
          <option value="">{t('Системный по умолчанию')}</option>
          {inputs.map((m) => (
            <option key={m.deviceId} value={m.deviceId}>
              {m.label || t('Микрофон')}
            </option>
          ))}
        </select>
        <Probe source="user" deviceId={a.micDeviceId} />
      </div>
      <div className="col">
        <Toggle
          on={a.captureSystem}
          onChange={(v) => void ctx.patch({ audio: { captureSystem: v } })}
          label={t('Звук собеседника')}
          hint={
            isMac
              ? t('Весь звук, который играет Mac. Нужен доступ «Запись экрана и системного звука».')
              : t('Звук с выбранного устройства воспроизведения: наушников, динамиков или канала Sonar.')
          }
        />
        {isMac ? (
          <>
            <div className="small muted">{t('Если при проверке тишина, хотя звук играет, посмотрите, включён ли Copilot в этом списке.')}</div>
            <div className="row">
              <PrivacyButton pane="screen" />
            </div>
          </>
        ) : (
          <PlaybackDeviceSelect ctx={ctx} outputs={outputs} outputError={outputError} />
        )}
        <div className="small muted">{t('Совет: наушники убирают эхо собеседника в микрофоне.')}</div>
        <Probe source="remote" deviceId={isMac ? null : a.systemDeviceId} />
      </div>
    </div>
  )
  return isMac ? (
    <div className="col">
      <MacPermissions />
      {devices}
    </div>
  ) : (
    devices
  )
}

function PlaybackDeviceSelect({ ctx, outputs, outputError }: { ctx: Ctx; outputs: PlaybackDevice[]; outputError: string | null }) {
  const a = ctx.settings.audio
  return (
    <>
      <label className="field">
        <span>{t('Источник звука собеседника — устройство воспроизведения')}</span>
        <select className="input" value={a.systemDeviceId ?? ''} onChange={(e) => void ctx.patch({ audio: { systemDeviceId: e.target.value || null } })}>
          <option value="">{t('Автоматически — системный звук')}</option>
          {a.systemDeviceId && !outputs.some((m) => m.id === a.systemDeviceId) && (
            <option value={a.systemDeviceId}>{outputError ? t('Выбранное устройство (список не получен)') : t('Выбранное устройство недоступно')}</option>
          )}
          {outputs.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
      </label>
      <ErrorText text={outputError && t('Список устройств не получен: {why}', { why: outputError })} />
      {a.systemDeviceId && (
        <div className="small muted">
          {outputError
            ? t(
                'Если сессия начнётся сейчас, вместо выбранного устройства будет слышен весь звук Windows. Выбор сохранён: каждая новая сессия сначала пробует его.'
              )
            : t(
                'Если помощник loopback.exe не заработает, вместо выбранного устройства будет слышен весь звук Windows, и статус об этом скажет. Если устройство отключено, приложение ждёт его.'
              )}
        </div>
      )}
      <div className="small muted">
        {t(
          '«Автоматически» — весь звук Windows, как раньше. Отдельное устройство полезно, если звонок идёт в другие наушники или в канал виртуального микшера (например, Chat в SteelSeries Sonar). Выбор применяется при запуске новой сессии.'
        )}
      </div>
    </>
  )
}

export function AudioTab({ ctx, asr }: { ctx: Ctx; asr: AsrStatus | null }) {
  const s = ctx.settings.asr
  const isCloud = s.mode === 'cloud'
  const [vocab, setVocab] = useState(s.vocabulary.join(', '))
  const [cloudUrl, setCloudUrl] = useState(s.cloudUrl)
  const [cloudModel, setCloudModel] = useState(s.cloudModel)
  const [cloudKey, setCloudKey] = useState('')
  const [cloudMsg, setCloudMsg] = useState<string | null>(null)
  const [cloudErr, setCloudErr] = useState<string | null>(null)
  const [cloudBusy, setCloudBusy] = useState(false)
  useEffect(() => setCloudUrl(s.cloudUrl), [s.cloudUrl])
  useEffect(() => setCloudModel(s.cloudModel), [s.cloudModel])

  const applyCloudPreset = (url: string, model: string) => {
    setCloudUrl(url)
    setCloudModel(model)
    setCloudErr(null)
    setCloudMsg(null)
    void ctx.patch({ asr: { cloudUrl: url, cloudModel: model } })
  }

  const saveCloudKey = async () => {
    setCloudErr(null)
    setCloudMsg(null)
    try {
      const r = await api.asr.setCloudKey(cloudKey)
      setCloudKey('')
      if (r.hasKey) setCloudMsg(t('Ключ сохранён'))
    } catch (e) {
      setCloudErr((e as Error).message)
    }
  }

  const testCloud = async () => {
    setCloudBusy(true)
    setCloudErr(null)
    setCloudMsg(null)
    try {
      await ctx.patch({ asr: { cloudUrl: cloudUrl.trim(), cloudModel: cloudModel.trim() } })
      const r = await api.asr.testCloud()
      if (r.ok) setCloudMsg(t('STT отвечает: {ms} мс', { ms: r.latencyMs }))
      else setCloudErr(r.error)
    } catch (e) {
      setCloudErr((e as Error).message)
    } finally {
      setCloudBusy(false)
    }
  }

  return (
    <div className="col" style={{ gap: 16 }}>
      <section className="card col">
        <h2>{t('Устройства')}</h2>
        <DeviceSettings ctx={ctx} />
        <div className="small muted">{t('Сырое аудио на диск не пишется. Пауза и «Завершить» останавливают захват полностью.')}</div>
      </section>
      <section className="card col">
        <h2>{isCloud ? t('Распознавание речи (облачный STT)') : t('Распознавание речи (локально, whisper.cpp)')}</h2>
        <div className="row wrap" style={{ gap: 8 }}>
          <button
            className={`btn sm ${!isCloud ? 'primary' : ''}`}
            onClick={() => void ctx.patch({ asr: { mode: 'local' } })}
          >
            {t('Локально (whisper.cpp)')}
          </button>
          <button
            className={`btn sm ${isCloud ? 'primary' : ''}`}
            onClick={() => void ctx.patch({ asr: { mode: 'cloud' } })}
          >
            {t('Облако (/audio/transcriptions)')}
          </button>
        </div>
        {isCloud ? (
          <div className="col" style={{ gap: 10 }}>
            <div className="small muted">
              {t('Облачный STT (OpenAI-compatible) — например Groq whisper-large-v3-turbo для быстрого и точного чешского. Ключ хранится в DPAPI.')}
            </div>
            <div className="row wrap" style={{ gap: 8 }}>
              <button className="btn sm" onClick={() => applyCloudPreset('https://api.groq.com/openai/v1', 'whisper-large-v3-turbo')}>
                Groq · whisper-large-v3-turbo
              </button>
              <button className="btn sm" onClick={() => applyCloudPreset('https://api.openai.com/v1', 'whisper-1')}>
                OpenAI · whisper-1
              </button>
            </div>
            {!ctx.settings.consent.cloud && !/127\.0\.0\.1|localhost/.test(cloudUrl) && (
              <div className="banner warn small row between" style={{ gap: 8 }}>
                <span>{t('Для облачного STT нужно разрешение на отправку в облако.')}</span>
                <button className="btn sm" onClick={() => void ctx.patch({ consent: { cloud: true, acceptedAt: Date.now() } })}>
                  {t('Разрешить отправку в облако')}
                </button>
              </div>
            )}
            <div className="grid2">
              <label className="field">
                <span>{t('Адрес API')}</span>
                <input
                  className="input mono"
                  value={cloudUrl}
                  onChange={(e) => setCloudUrl(e.target.value)}
                  onBlur={() => {
                    setCloudErr(null)
                    void ctx.patch({ asr: { cloudUrl: cloudUrl.trim() } }).catch((e: Error) => setCloudErr(e.message))
                  }}
                />
              </label>
              <label className="field">
                <span>{t('ID модели')}</span>
                <input
                  className="input mono"
                  value={cloudModel}
                  onChange={(e) => setCloudModel(e.target.value)}
                  onBlur={() => void ctx.patch({ asr: { cloudModel: cloudModel.trim() } })}
                />
              </label>
            </div>
            <label className="field">
              <span>
                {t('API-ключ')}{' '}
                {asr?.cloudHasKey && <span className="chip">{isMac ? t('ключ зашифрован') : t('ключ в DPAPI')}</span>}
              </span>
              <div className="row" style={{ gap: 8 }}>
                <input
                  className="input mono grow"
                  type="password"
                  autoComplete="off"
                  value={cloudKey}
                  onChange={(e) => setCloudKey(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && cloudKey.trim() && void saveCloudKey()}
                  placeholder={asr?.cloudHasKey ? '••••••••' : ''}
                />
                <button className="btn sm primary" disabled={!cloudKey.trim()} onClick={() => void saveCloudKey()}>
                  {t('Сохранить ключ')}
                </button>
                {asr?.cloudHasKey && (
                  <button
                    className="btn sm danger"
                    onClick={async () => {
                      setCloudErr(null)
                      setCloudMsg(null)
                      await api.asr.setCloudKey('')
                    }}
                  >
                    {t('Удалить ключ')}
                  </button>
                )}
              </div>
            </label>
            <div className="row" style={{ gap: 8 }}>
              <button className="btn sm" disabled={cloudBusy} onClick={() => void testCloud()}>
                {cloudBusy ? t('Проверяю…') : t('Проверить STT')}
              </button>
              {cloudMsg && <span className="small">{cloudMsg}</span>}
            </div>
            <ErrorText text={cloudErr ?? asr?.error ?? null} />
          </div>
        ) : (
          <AsrInstaller ctx={ctx} asr={asr} />
        )}
        <div className="grid2">
          <label className="field">
            <span>{t('Язык речи')}</span>
            <select className="input" value={s.language} onChange={(e) => void ctx.patch({ asr: { language: e.target.value as 'auto' | Lang } })}>
              <AsrLangOptions />
            </select>
          </label>
          <label className="field">
            <span>{t('Язык ответов')}</span>
            <select className="input" value={ctx.settings.answerLang} onChange={(e) => void ctx.patch({ answerLang: e.target.value as 'auto' | Lang })}>
              <AnswerLangOptions />
            </select>
          </label>
          {!isCloud && (
            <label className="field">
              <span>{t('Потоков процессора')}</span>
              <input
                className="input"
                type="number"
                min={1}
                max={32}
                value={s.threads}
                onChange={(e) => void ctx.patch({ asr: { threads: Number(e.target.value) } })}
              />
            </label>
          )}
          <label className="field">
            <span>{t('Конец фразы')}</span>
            <select
              className="input"
              value={ctx.settings.audio.endOfSpeech}
              onChange={(e) => void ctx.patch({ audio: { endOfSpeech: e.target.value as EndOfSpeech } })}
            >
              <option value="reliable">{t('Надёжнее — пауза 0,7 с (по умолчанию)')}</option>
              <option value="patient">{t('Плавнее — пауза 1,1 с (рекомендуется для чешского)')}</option>
              <option value="fast">{t('Быстрее — пауза 0,4 с')}</option>
            </select>
            <span className="small faint">{t('Быстрее — ответ раньше, но вопрос с паузой может разбиться на части. Применяется к следующей сессии.')}</span>
          </label>
        </div>
        <label className="field">
          <span>{t('Словарь терминов — помогает правильно писать названия (через запятую)')}</span>
          <input
            className="input"
            value={vocab}
            onChange={(e) => setVocab(e.target.value)}
            onBlur={() =>
              void ctx.patch({
                asr: {
                  vocabulary: vocab
                    .split(',')
                    .map((x) => x.trim())
                    .filter(Boolean)
                }
              })
            }
          />
        </label>
        {asr?.lastLatencyMs != null && (
          <div className="small muted">{t('Последняя задержка распознавания: {lastLatencyMs} мс', { lastLatencyMs: asr.lastLatencyMs })}</div>
        )}
      </section>
    </div>
  )
}
