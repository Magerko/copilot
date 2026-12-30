import { t, tk } from '@shared/i18n'
import type { DiagCheck, DiagReport, ModelRole, Settings } from '@shared/types'
import type { AsrManager } from './asr/manager'
import type { NetGuard } from './net/guard'
import type { ProviderRegistry } from './providers/registry'
import { toAppError } from './providers/errors'
import type { Ocr } from './screen/ocr'
import type { Db } from './storage/db'

export interface DiagDeps {
  settings: Settings
  registry: ProviderRegistry
  asr: AsrManager
  ocr: Ocr
  secretsOk: boolean
  shortcutConflicts: string[]
  protectionSupported: boolean
  db: Db
  guard: NetGuard
}

const ROLE_LABEL: Partial<Record<ModelRole, string>> = { quick_answer: tk('Быстрый ответ'), deep_answer: tk('Подробный ответ'), vision: tk('Изображения') }

export async function runDiagnostics(d: DiagDeps): Promise<DiagReport> {
  const mac = process.platform === 'darwin'
  const checks: DiagCheck[] = []
  const add = (id: string, label: string, ok: boolean | null, detail: string) => checks.push({ id, label, ok, detail })

  add(
    'secrets',
    mac ? t('Хранилище ключей (Связка ключей)') : t('Хранилище ключей (DPAPI)'),
    d.secretsOk,
    !d.secretsOk
      ? t('Шифрование недоступно — ключи не сохраняются')
      : mac
        ? t('Ключи шифруются системой macOS под вашей учётной записью')
        : t('Ключи шифруются системой Windows под вашей учётной записью')
  )

  const st = d.asr.status
  if (d.settings.asr.mode === 'cloud') {
    const ok = await d.asr.ensure()
    add('asr', t('Распознавание речи'), ok, ok ? t('{model} · облако', { model: st.model }) : (d.asr.status.error ?? t('не запускается')))
  } else if (!st.binary || !st.modelPresent) add('asr', t('Распознавание речи'), false, t('Не установлено — откройте «Речь и звук» → «Установить»'))
  else {
    const ok = await d.asr.ensure()
    add(
      'asr',
      t('Распознавание речи'),
      ok,
      ok
        ? st.lastLatencyMs
          ? t('whisper {model} запущен локально, последняя задержка {ms} мс', { model: st.model, ms: st.lastLatencyMs })
          : t('whisper {model} запущен локально', { model: st.model })
        : (d.asr.status.error ?? t('не запускается'))
    )
  }

  for (const role of Object.keys(ROLE_LABEL) as ModelRole[]) {
    const target = d.registry.resolve(role, d.settings)
    if (!target) {
      add(`role:${role}`, t(ROLE_LABEL[role]!), role === 'quick_answer' ? false : null, t('Модель не выбрана'))
      continue
    }
    const t0 = Date.now()
    try {
      await d.registry.models(target.cfg.id, true)
      add(
        `role:${role}`,
        t(ROLE_LABEL[role]!),
        true,
        t('{label} · {model} — соединение {ms} мс', { label: target.cfg.label, model: target.model, ms: Date.now() - t0 }) +
          (target.isLocal ? ` · ${t('локально')}` : '')
      )
    } catch (e) {
      const err = toAppError(e)
      add(`role:${role}`, t(ROLE_LABEL[role]!), false, `${target.cfg.label}: ${err.message}${err.detail ? ` (${err.detail})` : ''}`)
    }
  }

  add(
    'shortcuts',
    t('Горячие клавиши'),
    d.shortcutConflicts.length === 0,
    d.shortcutConflicts.length ? t('Конфликты: {v}', { v: d.shortcutConflicts.join('; ') }) : t('Все сочетания зарегистрированы, конфликтов нет')
  )
  add(
    'protection',
    t('Защита окна подсказок от захвата'),
    d.protectionSupported ? null : false,
    d.protectionSupported
      ? mac
        ? t(
            'Системный флаг NSWindowSharingNone доступен. Результат зависит от способа захвата — проверьте у получателя: начните демонстрацию экрана и попросите собеседника сказать, видно ли окно подсказок.'
          )
        : t(
            'Системный флаг WDA_EXCLUDEFROMCAPTURE доступен. Результат зависит от способа захвата — проверьте у получателя: начните демонстрацию экрана и попросите собеседника сказать, видно ли окно подсказок.'
          )
      : t('Нужна Windows 10 2004 или новее')
  )

  if (d.settings.offline) {
    try {
      await d.guard.fetch('https://example.com/')
      add('offline', t('Офлайн-режим'), false, t('Внешний запрос НЕ заблокирован'))
    } catch {
      add('offline', t('Офлайн-режим'), true, t('Внешние адреса заблокированы на уровне приложения'))
    }
  } else add('offline', t('Офлайн-режим'), null, t('Выключен: разрешены запросы к выбранным провайдерам'))

  add(
    'ocr',
    t('Локальный OCR'),
    d.ocr.installed() ? true : null,
    d.ocr.installed() ? t('Установлен (eng, rus, ukr)') : t('Не установлен — нужен только для моделей без vision')
  )

  const integrity = (d.db.sql.prepare('PRAGMA quick_check').get() as Record<string, string>)?.quick_check
  add('db', t('Локальная база'), integrity === 'ok', integrity === 'ok' ? t('Целостность в порядке') : t('Проблема: {integrity}', { integrity }))

  return { at: Date.now(), checks }
}
