import type { UiLang } from '../types'
import { DICT } from './dict'

export type { UiLang }
export const UI_LANGS: UiLang[] = ['en', 'ru', 'uk', 'zh']

/** Native names for the language picker; they stay untranslated on purpose. */
export const UI_LANG_NAMES: Record<UiLang, string> = { en: 'English', ru: 'Русский', uk: 'Українська', zh: '简体中文' }

const COLUMN: Record<Exclude<UiLang, 'ru'>, number> = { en: 0, uk: 1, zh: 2 }
const LOCALE: Record<UiLang, string> = { en: 'en-US', ru: 'ru-RU', uk: 'uk-UA', zh: 'zh-CN' }

// Each process (main, every window) keeps its own current language.
let lang: UiLang = 'en'

export function setLang(l: UiLang): void {
  lang = UI_LANGS.includes(l) ? l : 'en'
  if (typeof document !== 'undefined') document.documentElement.lang = LOCALE[lang]
}

export function getLang(): UiLang {
  return lang
}

/** BCP 47 tag of the UI language, for dates and numbers. */
export function locale(): string {
  return LOCALE[lang]
}

/**
 * I use the Russian text as the key: it is what the code was written in, and a missing translation falls back to it
 * (the completeness test keeps that from shipping). {name} placeholders are filled after translating.
 */
export function t(ru: string, vars?: Record<string, string | number | null | undefined>): string {
  const e = lang === 'ru' ? undefined : DICT[ru]
  let out = e ? e[COLUMN[lang as Exclude<UiLang, 'ru'>]] || ru : ru
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v ?? ''))
  return out
}

/** Translates a key whose values may themselves be keys (a reason such as «пауза»); other text passes through unchanged. */
export function tMsg(k: string, v?: Record<string, string | number>): string {
  if (!v) return t(k)
  return t(k, Object.fromEntries(Object.entries(v).map(([n, x]) => [n, typeof x === 'string' ? t(x) : x])))
}

/** The default profile is stored under the name of the language it was created in; I show it in the current one unless renamed. */
export function profileName(p: { id: string; name: string }): string {
  const known = DICT['Основной']
  return p.id === 'default' && (p.name === 'Основной' || !!known?.includes(p.name)) ? t('Основной') : p.name
}

/** Marks a key that is stored now and translated later with t(), e.g. labels in module-level tables. */
export function tk(ru: string): string {
  return ru
}

/** First supported language from the OS preference list (e.g. «uk-UA», «zh-Hans-CN»), else English. */
export function detectUiLang(preferred: readonly string[]): UiLang {
  for (const tag of preferred) {
    const base = tag.toLowerCase().split(/[-_]/)[0]
    if (base === 'ru' || base === 'uk' || base === 'en' || base === 'zh') return base
  }
  return 'en'
}
