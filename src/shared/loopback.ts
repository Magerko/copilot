import { tk } from './i18n'
import type { LoopbackFailure } from './types'

/** Reason keys: they are sent over IPC as keys and translated where they are shown. */
export const LOOPBACK_REASON: Record<LoopbackFailure, string> = {
  device: tk('выбранное устройство воспроизведения недоступно'),
  helper_missing: tk('помощник loopback.exe не найден'),
  helper_failed: tk('помощник loopback.exe не запускается или завершился с ошибкой'),
  helper_timeout: tk('помощник loopback.exe не отвечает')
}

/** The overlay text for the device reason: nothing is captured until the device is back. */
export const DEVICE_LOST_NOTICE = tk('Собеседника не слышно: выбранное устройство воспроизведения недоступно. Подключите его, и звук вернётся сам; другое устройство из «Настройки → Речь и звук» включится со следующей сессии.')

export const SYSTEM_FALLBACK = tk('слышен весь звук Windows, потому что {why}')

export const SYSTEM_FALLBACK_NOTICE = tk(
  'Захватывается ВЕСЬ звук Windows, а не только выбранное устройство, потому что {why}. Вместе с собеседником слышно всё остальное, что играет на компьютере.'
)
