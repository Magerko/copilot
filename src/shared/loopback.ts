import { tk } from './i18n'
import type { LoopbackFailure } from './types'

/** Reason keys: they are sent over IPC as keys and translated where they are shown. */
export const LOOPBACK_REASON: Record<LoopbackFailure, string> = {
  device: tk('выбранное устройство воспроизведения недоступно'),
  helper_missing: tk('помощник loopback.exe не найден'),
  helper_failed: tk('помощник loopback.exe не запускается или завершился с ошибкой'),
  helper_timeout: tk('помощник loopback.exe не отвечает')
}

export const SYSTEM_FALLBACK = tk('слышен весь звук Windows, потому что {why}')

export const SYSTEM_FALLBACK_NOTICE = tk(
  'Захватывается ВЕСЬ звук Windows, а не только выбранное устройство, потому что {why}. Вместе с собеседником слышно всё остальное, что играет на компьютере.'
)
