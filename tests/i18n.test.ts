import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, sep } from 'node:path'
import ts from 'typescript'
import { afterEach, describe, expect, it } from 'vitest'
import { DICT } from '../src/shared/i18n/dict'
import { detectUiLang, profileName, setLang, t, UI_LANGS } from '../src/shared/i18n'
import { SettingsStore } from '../src/main/storage/settings'

const ROOT = join(__dirname, '..')
const CYRILLIC = /[А-Яа-яЁёІіЇїЄєҐґ]/

// Russian text here is data, not UI: LLM prompts, the question detector and ASR filters work on the conversation
// language and must not change with the interface language. The i18n folder holds the dictionary itself.
const NOT_UI = new Set([
  'src/main/context/prompt.ts',
  'src/main/context/retrieval.ts',
  'src/main/session/detector.ts',
  'src/main/session/coordinator.ts',
  'src/shared/shortcuts.ts',
  'src/shared/i18n/dict.ts',
  'src/shared/i18n/index.ts'
])

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n)
    return statSync(p).isDirectory() ? sources(p) : /\.tsx?$/.test(n) ? [p] : []
  })
}

interface Scan {
  untranslated: string[]
  keys: Map<string, string>
  eager: string[]
}

// Code that runs while the module is imported: not inside a function, and not in an instance field initializer.
function runsAtImport(n: ts.Node): boolean {
  for (let p = n.parent; p; p = p.parent) {
    if (ts.isFunctionLike(p)) return false
    if (ts.isPropertyDeclaration(p) && !p.modifiers?.some((m) => m.kind === ts.SyntaxKind.StaticKeyword)) return false
  }
  return true
}

function scan(): Scan {
  const untranslated: string[] = []
  const keys = new Map<string, string>()
  const eager: string[] = []
  for (const file of sources(join(ROOT, 'src'))) {
    const rel = relative(ROOT, file).split(sep).join('/')
    const src = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
    const where = (n: ts.Node) => `${rel}:${src.getLineAndCharacterOfPosition(n.getStart()).line + 1}`
    const isKeyArg = (n: ts.Node) => {
      const p = n.parent
      return !!p && ts.isCallExpression(p) && ts.isIdentifier(p.expression) && (p.expression.text === 't' || p.expression.text === 'tk') && p.arguments[0] === n
    }
    const visit = (n: ts.Node): void => {
      if (ts.isRegularExpressionLiteral(n)) return
      // The language is still «en» at import time, so such a string would never follow the language switch.
      if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 't' && runsAtImport(n)) eager.push(where(n))
      const text =
        ts.isStringLiteral(n) ||
        ts.isNoSubstitutionTemplateLiteral(n) ||
        ts.isJsxText(n) ||
        ts.isTemplateHead(n) ||
        ts.isTemplateMiddle(n) ||
        ts.isTemplateTail(n)
          ? n.text
          : null
      if (text !== null) {
        if ((ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) && isKeyArg(n)) {
          if (!keys.has(n.text)) keys.set(n.text, where(n))
        } else if (CYRILLIC.test(text) && !NOT_UI.has(rel)) untranslated.push(`${where(n)} ${text.trim().slice(0, 80)}`)
      }
      ts.forEachChild(n, visit)
    }
    visit(src)
  }
  return { untranslated, keys, eager }
}

const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join(' ')

describe('interface translations', () => {
  const { untranslated, keys, eager } = scan()

  it('wraps every Russian UI string in t() or tk()', () => {
    expect(untranslated).toEqual([])
  })

  it('never calls t() while a module is being imported (use tk() and translate on render)', () => {
    expect(eager).toEqual([])
  })

  it('found the keys (guards against the scan silently matching nothing)', () => {
    expect(keys.size).toBeGreaterThan(400)
  })

  it('has en, uk and zh for every key used in the code', () => {
    const missing = [...keys].filter(([k]) => !DICT[k]).map(([k, at]) => `${at} ${k}`)
    expect(missing).toEqual([])
  })

  it('keeps no stale entries', () => {
    expect(Object.keys(DICT).filter((k) => !keys.has(k))).toEqual([])
  })

  it('translates every entry fully and keeps its placeholders', () => {
    const bad: string[] = []
    for (const [ru, [en, uk, zh]] of Object.entries(DICT)) {
      for (const [lang, v] of [
        ['en', en],
        ['uk', uk],
        ['zh', zh]
      ] as const) {
        if (!v.trim()) bad.push(`${lang} empty: ${ru}`)
        else if (placeholders(v) !== placeholders(ru)) bad.push(`${lang} placeholders: ${ru} → ${v}`)
      }
      // A Cyrillic letter in en/zh means the Russian text was copied instead of translated.
      if (CYRILLIC.test(en)) bad.push(`en not translated: ${ru}`)
      if (CYRILLIC.test(zh)) bad.push(`zh not translated: ${ru}`)
    }
    expect(bad).toEqual([])
  })
})

describe('t()', () => {
  afterEach(() => setLang('en'))

  it('returns the translation for every UI language and the key itself for Russian', () => {
    const key = 'Шаг {v} из {n}'
    const out = UI_LANGS.map((l) => {
      setLang(l)
      return t(key, { v: 2, n: 7 })
    })
    expect(out).toEqual(['Step 2 of 7', 'Шаг 2 из 7', 'Крок 2 з 7', '第 2 步，共 7 步'])
  })

  it('falls back to the Russian text for an unknown key', () => {
    setLang('zh')
    expect(t('нет такого ключа {x}', { x: 1 })).toBe('нет такого ключа 1')
  })
})

describe('detectUiLang', () => {
  it('picks the first supported OS language', () => {
    expect(detectUiLang(['uk-UA', 'en-US'])).toBe('uk')
    expect(detectUiLang(['de-DE', 'ru-RU'])).toBe('ru')
    expect(detectUiLang(['zh-Hans-CN'])).toBe('zh')
    expect(detectUiLang(['zh-TW'])).toBe('zh')
  })

  it('falls back to English', () => {
    expect(detectUiLang(['de-DE', 'fr-FR'])).toBe('en')
    expect(detectUiLang([])).toBe('en')
  })
})

describe('interface language on startup', () => {
  const withDir = (fn: (dir: string) => void) => {
    const dir = mkdtempSync(join(tmpdir(), 'copilot-lang-'))
    try {
      fn(dir)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }

  it('follows the OS on a fresh install', () =>
    withDir((dir) => expect(new SettingsStore(join(dir, 's.json'), join(dir, 'p.json'), 'zh').get().uiLang).toBe('zh')))

  it('keeps the saved language of an existing user', () =>
    withDir((dir) => {
      writeFileSync(join(dir, 's.json'), JSON.stringify({ onboarded: true, uiLang: 'uk' }))
      expect(new SettingsStore(join(dir, 's.json'), join(dir, 'p.json'), 'en').get().uiLang).toBe('uk')
    }))

  it('treats an old settings file without uiLang as Russian, the only language it ever showed', () =>
    withDir((dir) => {
      writeFileSync(join(dir, 's.json'), JSON.stringify({ onboarded: true }))
      expect(new SettingsStore(join(dir, 's.json'), join(dir, 'p.json'), 'en').get().uiLang).toBe('ru')
    }))
})

describe('default profile name', () => {
  afterEach(() => setLang('en'))

  it('follows the interface language while it still has any language’s default name', () => {
    for (const stored of ['Основной', 'Main', 'Основний', '主要']) {
      setLang('uk')
      expect(profileName({ id: 'default', name: stored })).toBe('Основний')
      setLang('zh')
      expect(profileName({ id: 'default', name: stored })).toBe('主要')
    }
  })

  it('leaves a renamed or another profile alone', () => {
    setLang('uk')
    expect(profileName({ id: 'default', name: 'Яндекс — Senior' })).toBe('Яндекс — Senior')
    expect(profileName({ id: 'a1b2', name: 'Main' })).toBe('Main')
  })
})
