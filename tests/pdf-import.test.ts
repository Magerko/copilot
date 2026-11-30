import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { t } from '@shared/i18n'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { extractText } from '../src/main/context/importers'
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

  it('returns only the page headers for a PDF without text', async () => {
    const p = await put('empty.pdf', makePdf({ pages: [[], []] }))
    expect(await extractText(p)).toBe(page(1, '') + '\n\n' + page(2, ''))
  })

  it('rejects a corrupted file', async () => {
    const good = makePdf({ pages: [['Hello']] })
    await expect(extractText(await put('trunc.pdf', good.subarray(0, 60)))).rejects.toThrow()
    await expect(extractText(await put('junk.pdf', Buffer.from('this is not a pdf at all')))).rejects.toThrow()
  })

  it('rejects a password-protected file', async () => {
    const p = await put('locked.pdf', makePdf({ pages: [['Secret text']], userPassword: 'hunter2' }))
    const err = await extractText(p).then(
      () => null,
      (e: Error) => e
    )
    expect(err).toBeInstanceOf(Error)
    expect(err!.message).toMatch(/password/i)
  })

  it('rejects a file over 15 MB before parsing it', async () => {
    const head = makePdf({ pages: [['Hello']] })
    const p = await put('big.pdf', Buffer.concat([head, Buffer.alloc(15 * 1024 * 1024)]))
    await expect(extractText(p)).rejects.toThrow(t('Файл больше 15 МБ'))
  })
})
