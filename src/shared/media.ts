import { tk } from './i18n'

export type MediaAccess = 'granted' | 'denied' | 'restricted' | 'not-determined' | 'unknown'
export type PrivacyPane = 'microphone' | 'screen'

export interface MediaAccessReport {
  /** false where the OS does not gate capture per app (Windows), so the UI shows nothing. */
  gated: boolean
  microphone: MediaAccess
  screen: MediaAccess
}

// Keys: they travel over IPC and are translated where they are shown.
export const MAC_SCREEN_HINT = tk(
  'нет доступа «Запись экрана и системного звука». Включите Copilot в Системных настройках → Конфиденциальность и безопасность и перезапустите приложение'
)
export const MAC_AUDIO_HINT = tk(
  'macOS не отдаёт системный звук. Включите Copilot в Системных настройках → Конфиденциальность и безопасность → «Запись экрана и системного звука» и перезапустите приложение'
)
export const MAC_MIC_HINT = tk('нет доступа к микрофону. Включите Copilot в Системных настройках → Конфиденциальность и безопасность → «Микрофон»')
