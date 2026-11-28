import { locale, t, UI_LANG_NAMES, UI_LANGS } from '@shared/i18n'
import { useState, type ReactNode } from 'react'
import type { ComponentStatus, UiLang } from '@shared/types'
import { newIssueUrl } from '@shared/links'
import { api } from '../lib/api'

export function Toggle({ on, onChange, label, hint }: { on: boolean; onChange: (v: boolean) => void; label: ReactNode; hint?: ReactNode }) {
  return (
    <div className="row" style={{ alignItems: 'flex-start' }}>
      <button type="button" role="switch" aria-checked={on} className={`toggle ${on ? 'on' : ''}`} onClick={() => onChange(!on)} style={{ marginTop: 2 }} />
      <div className="grow">
        <div>{label}</div>
        {hint && <div className="small muted">{hint}</div>}
      </div>
    </div>
  )
}

export function Status({ name, st }: { name: string; st: ComponentStatus }) {
  return (
    <div className="status-row">
      <span className={`dot ${st.state}`} />
      <span className="status-name">{name}</span>
      <span className="status-label muted" title={st.label}>
        {st.label}
      </span>
    </div>
  )
}

export function Section({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="card col" style={{ gap: 14 }}>
      <div className="row between">
        <h2>{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  )
}

export function Meter({ value }: { value: number }) {
  const pct = Math.min(100, Math.round(Math.sqrt(Math.max(0, value)) * 220))
  return (
    <div className="meter" aria-label={t('уровень')}>
      <i style={{ width: `${pct}%`, background: pct > 85 ? 'var(--warn)' : 'var(--ok)' }} />
    </div>
  )
}

/** Copy the diagnostics report, or copy it and open an empty GitHub issue form for the user to paste it into. */
export function ReportActions({ title }: { title: string }) {
  const [msg, setMsg] = useState<string | null>(null)
  const copy = async () => {
    try {
      await api.copy(await api.diagReport())
      setMsg(t('Отчёт скопирован — вставьте его в сообщение о проблеме.'))
    } catch (e) {
      setMsg((e as Error).message)
    }
  }
  const issue = async () => {
    try {
      // A report in the URL would reach GitHub and the browser history the moment the page opens, before the user has
      // seen it. Through the clipboard nothing leaves the machine until they paste and submit.
      const fence = '```'
      await api.copy([fence, await api.diagReport(), fence].join('\n'))
      await api.open(
        newIssueUrl(title, ['<!-- What were you doing, what went wrong? -->', '', '<!-- Paste the diagnostics report from the clipboard here. -->'].join('\n'))
      )
      setMsg(t('Отчёт скопирован. Вставьте его в форму на GitHub, проверьте и отправьте.'))
    } catch (e) {
      setMsg((e as Error).message)
    }
  }
  return (
    <div className="col" style={{ gap: 4 }}>
      <div className="row wrap">
        <button className="btn sm" onClick={() => void copy()}>
          {t('Скопировать отчёт диагностики')}
        </button>
        <button className="btn sm ghost" onClick={() => void issue()}>
          {t('Сообщить о проблеме на GitHub')}
        </button>
      </div>
      <span className="small faint">
        {msg ?? t('В отчёте версии, железо, состояние распознавания и технический журнал — без ключей и текстов разговоров.')}
      </span>
    </div>
  )
}

/** Language names stay in their own language, so anyone can find theirs whatever the current UI language is. */
export function UiLangSelect({ value, onChange }: { value: UiLang; onChange: (l: UiLang) => void }) {
  return (
    <select className="input" value={value} onChange={(e) => onChange(e.target.value as UiLang)}>
      {UI_LANGS.map((l) => (
        <option key={l} value={l}>
          {UI_LANG_NAMES[l]}
        </option>
      ))}
    </select>
  )
}

export function ErrorText({ text }: { text: string | null }) {
  return text ? <div className="banner error small">{text}</div> : null
}

export function fmtDate(ms: number): string {
  return new Date(ms).toLocaleString(locale(), { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
}
