import { useEffect, useState } from 'react'
import type { AsrPreflightIssue, AsrStatus, EndOfSpeech, Lang, PlaybackDevice, Source } from '@shared/types'
import { api } from '../../lib/api'
import { probeLevel } from '../../lib/audio'
import type { Ctx } from '../App'
import { ErrorText, Meter, ReportActions, Toggle } from '../ui'

const ASR_OPTIONS = [
  { backend: 'cpu' as const, model: 'base', title: 'Быстрый (процессор)', size: '≈160 МБ', note: '≈1 с на фразу на CPU. Подходит всем.' },
  { backend: 'cpu' as const, model: 'small', title: 'Точнее (процессор)', size: '≈500 МБ', note: '≈2 с на фразу — медленнее, но лучше на акцентах.' },
  {
    backend: 'cuda' as const,
    model: 'turbo',
    title: 'Максимум (видеокарта NVIDIA)',
    size: '≈1.3 ГБ',
    note: '≈0.1 с на фразу и лучшая точность. Первый запуск прогревается до 30 с.'
  }
]

// A fixed language is ~1.5× faster on CPU (spike S2, audit 2026-10-28) and never turns speech into a translation.
export const ASR_LANG_OPTIONS = (
  <>
    <option value="ru">Русский</option>
    <option value="uk">Українська</option>
    <option value="en">English</option>
    <option value="auto">Смешанный — автоопределение (медленнее)</option>
  </>
)

export function AsrInstaller({ ctx, asr, compact }: { ctx: Ctx; asr: AsrStatus | null; compact?: boolean }) {
  const [nvidia, setNvidia] = useState<boolean | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [blocked, setBlocked] = useState<{ backend: 'cpu' | 'cuda'; model: string; issues: AsrPreflightIssue[] } | null>(null)
  const [warnings, setWarnings] = useState<AsrPreflightIssue[]>([])
  useEffect(() => {
    void api.hasNvidia().then(setNvidia)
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
      <div className="asr-grid">
        {ASR_OPTIONS.filter((o) => !compact || o.model !== 'small').map((o) => {
          const active = cur.backend === o.backend && cur.model === o.model
          const ready = active && asr?.binary && asr?.modelPresent
          const disabled = busy || (o.backend === 'cuda' && nvidia === false)
          return (
            <div key={o.model} className={`asr-opt ${active ? 'on' : ''}`}>
              <b>{o.title}</b>
              <span className="small muted">{o.note}</span>
              <span className="small faint">
                Загрузка {o.size}
                {o.backend === 'cuda' && nvidia === false ? ' · NVIDIA не найдена' : ''}
              </span>
              <button className={`btn sm ${active ? '' : 'primary'}`} disabled={disabled || !!ready} onClick={() => void install(o.backend, o.model)}>
                {ready ? 'Установлено' : active ? 'Доустановить' : 'Установить и выбрать'}
              </button>
            </div>
          )
        })}
      </div>
      {dl && (
        <div className="col" style={{ gap: 4 }}>
          <div className="small">
            Загрузка: {dl.name} — {Math.round(dl.received / 1048576)} / {dl.total ? Math.round(dl.total / 1048576) : '?'} МБ
          </div>
          <div className="meter">
            <i style={{ width: `${dl.total ? (dl.received / dl.total) * 100 : 5}%`, background: 'var(--info)' }} />
          </div>
          <div className="small faint">Модели проверяются по SHA-256 после загрузки.</div>
        </div>
      )}
      {blocked ? (
        <div className="banner error small col" style={{ gap: 6 }}>
          <b>Установка остановлена до загрузки модели — компьютер не прошёл проверку:</b>
          {blocked.issues.map((i) => (
            <div key={i.id}>• {i.message}</div>
          ))}
          <div className="row">
            <button className="btn sm" disabled={busy} onClick={() => void install(blocked.backend, blocked.model, true)}>
              Всё равно установить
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
      {(blocked || err || asr?.error) && <ReportActions title="Распознавание речи не запускается" />}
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
      const max = await probeLevel(source, deviceId, 4000, setLevel)
      setVerdict(
        max > 0.02
          ? 'Сигнал есть — всё слышно.'
          : max > 0.004
            ? 'Очень тихо — проверьте громкость.'
            : source === 'user'
              ? 'Тишина. Проверьте выбранный микрофон и его громкость в Windows.'
              : 'Тишина. Включите звук в звонке/видео во время проверки.'
      )
    } catch (e) {
      setVerdict(`Ошибка: ${(e as Error).message}`)
    } finally {
      setLevel(0)
      setBusy(false)
    }
  }
  return (
    <div className="col" style={{ gap: 6 }}>
      <div className="row">
        <button className="btn sm" onClick={() => void run()} disabled={busy}>
          {busy ? 'Слушаю 4 с…' : source === 'user' ? 'Слышит ли меня?' : 'Слышит ли собеседника?'}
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
      void api.systemAudio
        .devices()
        .then((devices) => {
          setOutputs(devices)
          setOutputError(null)
        })
        .catch((e) => setOutputError(String(e)))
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
  return (
    <div className="grid2">
      <div className="col">
        <Toggle on={a.captureMic} onChange={(v) => void ctx.patch({ audio: { captureMic: v } })} label="Мой микрофон" hint="Ваша речь — источник «user»" />
        <select className="input" value={a.micDeviceId ?? ''} onChange={(e) => void ctx.patch({ audio: { micDeviceId: e.target.value || null } })}>
          <option value="">Системный по умолчанию</option>
          {inputs.map((m) => (
            <option key={m.deviceId} value={m.deviceId}>
              {m.label || 'Микрофон'}
            </option>
          ))}
        </select>
        <Probe source="user" deviceId={a.micDeviceId} />
      </div>
      <div className="col">
        <Toggle
          on={a.captureSystem}
          onChange={(v) => void ctx.patch({ audio: { captureSystem: v } })}
          label="Звук собеседника"
          hint="Звук с выбранного устройства воспроизведения: наушников, динамиков или канала Sonar."
        />
        <label className="field">
          <span>Источник звука собеседника — устройство воспроизведения</span>
          <select className="input" value={a.systemDeviceId ?? ''} onChange={(e) => void ctx.patch({ audio: { systemDeviceId: e.target.value || null } })}>
            <option value="">Автоматически — системный звук</option>
            {a.systemDeviceId && !outputs.some((m) => m.id === a.systemDeviceId) && <option value={a.systemDeviceId}>Выбранное устройство недоступно</option>}
            {outputs.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <ErrorText text={outputError} />
        <div className="small muted">
          «Автоматически» — весь звук Windows, как раньше. Отдельное устройство полезно, если звонок идёт в другие наушники или в канал виртуального микшера (например, Chat в SteelSeries Sonar). Выбор применяется при запуске новой сессии.
        </div>
        <div className="small muted">Совет: наушники убирают эхо собеседника в микрофоне.</div>
        <Probe source="remote" deviceId={a.systemDeviceId} />
      </div>
    </div>
  )
}

export function AudioTab({ ctx, asr }: { ctx: Ctx; asr: AsrStatus | null }) {
  const s = ctx.settings.asr
  const [vocab, setVocab] = useState(s.vocabulary.join(', '))
  return (
    <div className="col" style={{ gap: 16 }}>
      <section className="card col">
        <h2>Устройства</h2>
        <DeviceSettings ctx={ctx} />
        <div className="small muted">Сырое аудио на диск не пишется. Пауза и «Завершить» останавливают захват полностью.</div>
      </section>
      <section className="card col">
        <h2>Распознавание речи (локально, whisper.cpp)</h2>
        <AsrInstaller ctx={ctx} asr={asr} />
        <div className="grid2">
          <label className="field">
            <span>Язык речи</span>
            <select className="input" value={s.language} onChange={(e) => void ctx.patch({ asr: { language: e.target.value as 'auto' | Lang } })}>
              {ASR_LANG_OPTIONS}
            </select>
          </label>
          <label className="field">
            <span>Потоков процессора</span>
            <input
              className="input"
              type="number"
              min={1}
              max={32}
              value={s.threads}
              onChange={(e) => void ctx.patch({ asr: { threads: Number(e.target.value) } })}
            />
          </label>
          <label className="field">
            <span>Конец фразы</span>
            <select
              className="input"
              value={ctx.settings.audio.endOfSpeech}
              onChange={(e) => void ctx.patch({ audio: { endOfSpeech: e.target.value as EndOfSpeech } })}
            >
              <option value="reliable">Надёжнее — пауза 0,7 с (по умолчанию)</option>
              <option value="fast">Быстрее — пауза 0,4 с</option>
            </select>
            <span className="small faint">Быстрее — ответ раньше, но вопрос с паузой может разбиться на части. Применяется к следующей сессии.</span>
          </label>
        </div>
        <label className="field">
          <span>Словарь терминов — помогает правильно писать названия (через запятую)</span>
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
        {asr?.lastLatencyMs != null && <div className="small muted">Последняя задержка распознавания: {asr.lastLatencyMs} мс</div>}
      </section>
    </div>
  )
}
