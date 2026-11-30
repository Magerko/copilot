import { tk } from '@shared/i18n'
import type { ProviderPreset, ProviderProtocol } from '@shared/types'

export interface PresetInfo {
  label: string
  protocol: ProviderProtocol
  baseUrl: string
  needsKey: boolean
  keyUrl?: string
  /** Signs in through a CLI instead of an API key. */
  login?: 'claude'
  note: string
}

export const PRESETS: Record<ProviderPreset, PresetInfo> = {
  'claude-sub': {
    label: tk('Claude по подписке'),
    protocol: 'claude-cli',
    baseUrl: 'https://claude.ai',
    needsKey: false,
    login: 'claude',
    note: tk('Ваш аккаунт Claude Pro/Max через официальный Claude Code — без API-ключа, расход из подписки. Только macOS.')
  },
  openai: {
    label: 'OpenAI',
    protocol: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    needsKey: true,
    keyUrl: 'https://platform.openai.com/api-keys',
    note: tk('Текст и изображения. Данные уходят в OpenAI.')
  },
  anthropic: {
    label: 'Anthropic (Claude)',
    protocol: 'anthropic',
    baseUrl: 'https://api.anthropic.com',
    needsKey: true,
    keyUrl: 'https://platform.claude.com/settings/keys',
    note: tk('Текст и изображения. Аудио не отправляется — только распознанный текст.')
  },
  gemini: {
    label: 'Google Gemini',
    protocol: 'gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    needsKey: true,
    keyUrl: 'https://aistudio.google.com/apikey',
    note: tk('Текст и изображения. Данные уходят в Google.')
  },
  anymodel: {
    label: 'AnyModel.org',
    protocol: 'openai',
    baseUrl: 'https://anymodel.org/v1',
    needsKey: true,
    keyUrl: 'https://anymodel.org',
    note: tk('Шлюз — отдельный получатель данных: он пересылает запрос выбранной модели.')
  },
  ollama: {
    label: tk('Ollama (локально)'),
    protocol: 'openai',
    baseUrl: 'http://127.0.0.1:11434/v1',
    needsKey: false,
    note: tk('Полностью на этом компьютере. Работает офлайн.')
  },
  lmstudio: {
    label: tk('LM Studio (локально)'),
    protocol: 'openai',
    baseUrl: 'http://127.0.0.1:1234/v1',
    needsKey: false,
    note: tk('Локальный OpenAI-совместимый сервер.')
  },
  custom: {
    label: tk('Свой endpoint (OpenAI-compatible)'),
    protocol: 'openai',
    baseUrl: 'http://127.0.0.1:8000/v1',
    needsKey: false,
    note: tk('vLLM, LiteLLM и любой совместимый сервер. Проверьте, кому уходят данные.')
  }
}
