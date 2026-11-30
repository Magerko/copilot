import { t } from '@shared/i18n'
import { readFile, stat } from 'node:fs/promises'
import { extname } from 'node:path'
import type { ExtractFailure, ExtractJob, ExtractResult } from './extract'

const MAX_BYTES = 15 * 1024 * 1024
// About a thousand pages. Splitting and indexing the text stays in the main process, so it has to be quick.
export const MAX_CHARS = 3_000_000

export interface ImportedDocument {
  text: string
  /** Something to know about a document that was imported all the same, e.g. that some pages are only pictures. */
  warning?: string
}

type Extract = (job: ExtractJob) => Promise<ExtractResult>

/** I extract text locally only (FR-C01): nothing leaves the machine during import. */
export async function readDocument(filePath: string, extract: Extract): Promise<ImportedDocument> {
  const { size } = await readable(stat(filePath))
  if (size > MAX_BYTES) throw new Error(t('Файл больше 15 МБ'))
  const ext = extname(filePath).toLowerCase()
  switch (ext) {
    case '.txt':
    case '.md':
    case '.markdown': {
      const text = (await readable(readFile(filePath, 'utf8'))).replace(/^﻿/, '')
      if (!text.trim()) throw new Error(t('В документе нет текста'))
      return { text }
    }
    case '.docx': {
      const [text] = await parse('docx', filePath, extract)
      if (!text.trim())
        throw new Error(t('В документе нет текста. Если текст в нём на картинках, распознайте его в другой программе и добавьте кнопкой «Вставить текст».'))
      return { text }
    }
    case '.pdf':
      return fromPages(await parse('pdf', filePath, extract))
    default:
      throw new Error(
        ext
          ? t('Формат {ext} не поддерживается — используйте PDF, DOCX, TXT или MD', { ext })
          : t('Файлы без расширения не поддерживаются — используйте PDF, DOCX, TXT или MD')
      )
  }
}

async function readable<T>(op: Promise<T>): Promise<T> {
  try {
    return await op
  } catch {
    throw new Error(t('Не удалось прочитать файл: его удалили или переместили, он занят другой программой или к нему нет доступа.'))
  }
}

async function parse(kind: ExtractJob['kind'], filePath: string, extract: Extract): Promise<string[]> {
  const data = await readable(readFile(filePath))
  if (!data.length) throw new Error(t('Файл пустой'))
  const r = await extract({ kind, data, maxChars: MAX_CHARS })
  if (!r.ok) throw new Error(failureText(r.reason, kind))
  return r.pages
}

function failureText(reason: ExtractFailure, kind: ExtractJob['kind']): string {
  switch (reason) {
    case 'password':
      return t('Документ защищён паролем. Откройте его, сохраните копию без пароля и импортируйте её.')
    case 'oldDoc':
      return t('Это документ с паролем или в старом формате DOC. Откройте его, сохраните как DOCX без пароля и импортируйте снова.')
    case 'tooLong':
      return t('В документе слишком много текста (больше {n} млн символов). Разделите его на части или импортируйте только нужное.', { n: MAX_CHARS / 1e6 })
    case 'tooBig':
      return t('Для разбора документа нужно слишком много памяти. Сохраните его заново, разделите на части или добавьте текст кнопкой «Вставить текст».')
    case 'timeout':
      return t('Документ разбирается слишком долго, импорт остановлен. Сохраните его заново, разделите на части или добавьте текст кнопкой «Вставить текст».')
    case 'crashed':
      return t('При разборе документа произошёл сбой. Попробуйте ещё раз, сохраните документ заново или добавьте текст кнопкой «Вставить текст».')
    case 'damaged':
      return kind === 'pdf'
        ? t('Файл повреждён или это не PDF. Откройте его в программе просмотра и сохраните заново.')
        : t('Файл повреждён или это не DOCX. Откройте его в Word и сохраните заново.')
  }
}

function fromPages(pages: string[]): ImportedDocument {
  const withText = pages.map((v, k) => ({ i: k + 1, v })).filter((p) => p.v)
  if (!withText.length)
    throw new Error(
      t('В документе нет текста: похоже, это скан. Распознайте его в программе с OCR и импортируйте результат или добавьте текст кнопкой «Вставить текст».')
    )
  const text = withText.map((p) => t('## Страница {i}\n{v}', p)).join('\n\n')
  const bare = pages.flatMap((v, k) => (v ? [] : [k + 1]))
  if (!bare.length) return { text }
  return { text, warning: t('Страницы без текста пропущены: {list}. Если это сканы, распознайте их в программе с OCR.', { list: ranges(bare) }) }
}

/** 1, 2, 3, 7 → «1–3, 7» */
function ranges(nums: number[]): string {
  const out: [number, number][] = []
  for (const n of nums) {
    const last = out.at(-1)
    if (last && last[1] === n - 1) last[1] = n
    else out.push([n, n])
  }
  const shown = out.slice(0, 10).map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`))
  return shown.join(', ') + (out.length > shown.length ? '…' : '')
}
