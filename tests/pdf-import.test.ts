import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { t } from '@shared/i18n'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { extractText, importDoc } from './helpers/import'
import { makePdf } from './helpers/make-pdf'

const page = (i: number, v: string) => t('## Страница {i}\n{v}', { i, v })

let dir: string
const put = async (name: string, data: Buffer) => {
  const p = join(dir, name)
  await writeFile(p, data)
  return p
}

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'copilot-pdf-'))
})
afterAll(async () => {
  await rm(dir, { recursive: true, force: true })
})

describe('PDF import', () => {
  it('keeps line breaks and page order across several pages', async () => {
    const p = await put(
      'multi.pdf',
      makePdf({
        pages: [
          ['Senior Backend Engineer', 'Skills: Python, PostgreSQL, Kafka'],
          ['Experience', 'Acme Corp, 2019-2024'],
          ['Education']
        ]
      })
    )
    const text = await extractText(p)
    expect(text).toBe(
      [
        page(1, 'Senior Backend Engineer\nSkills: Python, PostgreSQL, Kafka'),
        page(2, 'Experience\nAcme Corp, 2019-2024'),
        page(3, 'Education')
      ].join('\n\n')
    )
  })

  it('extracts Cyrillic text', async () => {
    const p = await put(
      'ru.pdf',
      makePdf({ pages: [['Опыт: 5 лет Python, FastAPI', 'Образование: МГУ, факультет ВМК, 2015']] })
    )
    const text = await extractText(p)
    expect(text).toContain('Опыт: 5 лет Python, FastAPI')
    expect(text).toContain('Образование: МГУ, факультет ВМК, 2015')
  })

  it('refuses a PDF without text: a scan must not pass for an imported document', async () => {
    const p = await put('empty.pdf', makePdf({ pages: [[], []] }))
    await expect(extractText(p)).rejects.toThrow(
      t('В документе нет текста: похоже, это скан. Распознайте его в программе с OCR и импортируйте результат или добавьте текст кнопкой «Вставить текст».')
    )
  })

  it('imports the pages that have text and names the ones that do not', async () => {
    const p = await put('partial.pdf', makePdf({ pages: [['Experience'], [], [], ['Education'], []] }))
    expect(await importDoc(p)).toEqual({
      text: page(1, 'Experience') + '\n\n' + page(4, 'Education'),
      warning: t('Страницы без текста пропущены: {list}. Если это сканы, распознайте их в программе с OCR.', { list: '2–3, 5' })
    })
    expect(await importDoc(await put('full.pdf', makePdf({ pages: [['Experience']] })))).toEqual({ text: page(1, 'Experience') })
  })

  it('rejects a corrupted file', async () => {
    const good = makePdf({ pages: [['Hello']] })
    const message = t('Файл повреждён или это не PDF. Откройте его в программе просмотра и сохраните заново.')
    await expect(extractText(await put('trunc.pdf', good.subarray(0, 60)))).rejects.toThrow(message)
    await expect(extractText(await put('junk.pdf', Buffer.from('this is not a pdf at all')))).rejects.toThrow(message)
    await expect(extractText(await put('zero.pdf', Buffer.alloc(0)))).rejects.toThrow(t('Файл пустой'))
  })

  it('rejects a password-protected file', async () => {
    const p = await put('locked.pdf', makePdf({ pages: [['Secret text']], userPassword: 'hunter2' }))
    const err = await extractText(p).then(
      () => null,
      (e: Error) => e
    )
    expect(err).toBeInstanceOf(Error)
    expect(err!.message).toBe(t('Документ защищён паролем. Откройте его, сохраните копию без пароля и импортируйте её.'))
  })

  it('rejects a file over 15 MB before parsing it', async () => {
    const head = makePdf({ pages: [['Hello']] })
    const p = await put('big.pdf', Buffer.concat([head, Buffer.alloc(15 * 1024 * 1024)]))
    await expect(extractText(p)).rejects.toThrow(t('Файл больше 15 МБ'))
  })
})
