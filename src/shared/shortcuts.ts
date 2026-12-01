import { tk } from './i18n'
import type { ShortcutAction } from './types'

export const SHORTCUT_LABEL: Record<ShortcutAction, string> = {
  toggleOverlay: tk('Показать / скрыть подсказки'),
  toggleListen: tk('Пауза / продолжить (или начать сессию)'),
  answerNow: tk('Ответить сейчас'),
  snapRegion: tk('Снимок области экрана'),
  scrollUp: tk('Прокрутить подсказки вверх'),
  scrollDown: tk('Прокрутить подсказки вниз'),
  expand: tk('Развернуть / подробный ответ'),
  panic: tk('Аварийная остановка всего'),
  toggleDock: tk('Скрыть / показать значок в Доке')
}

// Version 0.2.0 recorded e.key, so a Russian or Ukrainian layout saved «Control+Alt+Р». Electron cannot register that;
// the key is the one at the same place on a QWERTY keyboard.
const LAYOUT_FROM = 'ЙЦУКЕНГШЩЗХЪФЫВАПРОЛДЖЭЯЧСМИТЬБЮЁІЇЄҐ'
const LAYOUT_TO = 'QWERTYUIOP[]ASDFGHJKL;\'ZXCVBNM,.`S]\'\\'

/** Cyrillic letters in an accelerator become the Latin key at the same physical position (ЙЦУКЕН → QWERTY). */
export function migrateAccelerator(accel: string): string {
  if (!/[Ѐ-ӿ]/.test(accel)) return accel
  return accel
    .split('+')
    .map((part) => {
      const i = LAYOUT_FROM.indexOf(part.toUpperCase())
      return part.length === 1 && i >= 0 ? LAYOUT_TO[i] : part
    })
    .join('+')
}

const MODIFIER_ALIASES: Record<string, string> = {
  ctrl: 'control',
  cmdorctrl: 'control',
  commandorcontrol: 'control',
  option: 'alt',
  cmd: 'super',
  command: 'super',
  meta: 'super'
}

/** A comparable form: modifiers in a fixed order, aliases folded, case ignored. */
export function normalizeAccelerator(accel: string): string {
  const parts = accel
    .split('+')
    .map((p) => p.trim().toLowerCase())
    .filter(Boolean)
    .map((p) => MODIFIER_ALIASES[p] ?? p)
  const order = ['control', 'alt', 'shift', 'super']
  const mods = order.filter((m) => parts.includes(m))
  const rest = parts.filter((p) => !order.includes(p))
  return [...mods, ...rest].join('+')
}
