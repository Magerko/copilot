import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { crc32, deflateRawSync } from 'node:zlib'
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { extract, type ExtractFailure } from '../src/main/context/extract'
import { MAX_CHARS, readDocument } from '../src/main/context/importers'
import { setLang, UI_LANGS } from '../src/shared/i18n'
import { importDoc } from './helpers/import'
import { makePdf } from './helpers/make-pdf'

let dir: string
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'copilot-imp-'))
})
afterAll(() => rm(dir, { recursive: true, force: true }))
afterEach(() => setLang('en'))

const put = async (name: string, data: Buffer | string) => {
  const p = join(dir, name)
  await writeFile(p, data)
  return p
}
const message = (p: Promise<unknown>) =>
  p.then(
    () => 'imported',
    (e: Error) => e.message
  )

function zip(files: [name: string, data: string][], encrypted = false): Buffer {
  const local: Buffer[] = []
  const central: Buffer[] = []
  let offset = 0
  for (const [name, text] of files) {
    const data = Buffer.from(text)
    const packed = deflateRawSync(data)
    const n = Buffer.from(name)
    const common = Buffer.alloc(26)
    common.writeUInt16LE(20, 0)
    common.writeUInt16LE(encrypted ? 1 : 0, 2)
    common.writeUInt16LE(8, 4)
    common.writeUInt32LE(crc32(data), 10)
    common.writeUInt32LE(packed.length, 14)
    common.writeUInt32LE(data.length, 18)
    common.writeUInt16LE(n.length, 22)
    local.push(Buffer.from('PK\x03\x04', 'latin1'), common, n, packed)
    const tail = Buffer.alloc(14)
    tail.writeUInt32LE(offset, 10)
    central.push(Buffer.from('PK\x01\x02\x14\x00', 'latin1'), common, tail, n)
    offset += 30 + n.length + packed.length
  }
  const cd = Buffer.concat(central)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(files.length, 8)
  end.writeUInt16LE(files.length, 10)
  end.writeUInt32LE(cd.length, 12)
  end.writeUInt32LE(offset, 16)
  return Buffer.concat([...local, cd, end])
}

const OFFICE = 'http://schemas.openxmlformats.org'
const docx = (body: string, encrypted = false) =>
  zip(
    [
      ['[Content_Types].xml', `<Types xmlns="${OFFICE}/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>`],
      [
        '_rels/.rels',
        `<Relationships xmlns="${OFFICE}/package/2006/relationships"><Relationship Id="r" Type="${OFFICE}/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`
      ],
      ['word/document.xml', `<w:document xmlns:w="${OFFICE}/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`]
    ],
    encrypted
  )
const OLD_DOC = Buffer.concat([Buffer.from('d0cf11e0a1b11ae1', 'hex'), Buffer.alloc(512)])

describe('a DOCX that cannot be imported', () => {
  it('is told apart by what is wrong with it', async () => {
    setLang('en')
    expect((await importDoc(await put('ok.docx', docx('<w:p><w:r><w:t>Five years of Python</w:t></w:r></w:p>')))).text).toContain('Five years of Python')
    expect(await message(importDoc(await put('enc.docx', docx('<w:p/>', true))))).toMatch(/protected with a password/)
    expect(await message(importDoc(await put('old.docx', OLD_DOC)))).toMatch(/password or is in the old DOC format/)
    expect(await message(importDoc(await put('text.docx', 'not a zip at all')))).toMatch(/damaged or is not a DOCX/)
    expect(await message(importDoc(await put('cut.docx', docx('<w:p/>').subarray(0, 200))))).toMatch(/damaged or is not a DOCX/)
    expect(await message(importDoc(await put('zip.docx', zip([['a.txt', 'x']]))))).toMatch(/damaged or is not a DOCX/)
    expect(await message(importDoc(await put('zero.docx', '')))).toBe('The file is empty')
    expect(await message(importDoc(await put('blank.docx', docx('<w:p/>'))))).toMatch(/has no text\. If its text is in pictures/)
  })
})

describe('other documents that cannot be imported', () => {
  it('get a message of their own', async () => {
    setLang('en')
    expect(await message(importDoc(await put('blank.txt', '  \n')))).toBe('The document has no text')
    expect(await message(importDoc(join(dir, 'gone.pdf')))).toMatch(/Could not read the file/)
    expect(await message(importDoc(await put('a.xyz', 'x')))).toMatch(/Format \.xyz is not supported/)
  })
})

describe('the limit on extracted text', () => {
  it('stops a PDF and a DOCX', async () => {
    const pdf = new Uint8Array(makePdf({ pages: [['12345'], ['67890'], ['x']] }))
    expect(await extract({ kind: 'pdf', data: pdf, maxChars: 11 })).toEqual({ ok: true, pages: ['12345', '67890', 'x'] })
    expect(await extract({ kind: 'pdf', data: pdf, maxChars: 10 })).toEqual({ ok: false, reason: 'tooLong' })
    const word = new Uint8Array(docx('<w:p><w:r><w:t>1234567890</w:t></w:r></w:p>'))
    expect(await extract({ kind: 'docx', data: word, maxChars: 12 })).toMatchObject({ ok: true })
    expect(await extract({ kind: 'docx', data: word, maxChars: 11 })).toEqual({ ok: false, reason: 'tooLong' })
    expect(MAX_CHARS).toBe(3_000_000)
  })
})

describe('import errors', () => {
  const reasons: ExtractFailure[] = ['password', 'damaged', 'oldDoc', 'tooLong', 'tooBig', 'timeout', 'crashed']

  it('are readable and different in every interface language', async () => {
    const pdf = await put('any.pdf', 'x')
    const word = await put('any.docx', 'x')
    const all = new Map<string, Set<string>>()
    for (const lang of UI_LANGS) {
      setLang(lang)
      const seen = new Set<string>()
      for (const reason of reasons) seen.add(await message(readDocument(pdf, async () => ({ ok: false, reason }))))
      seen.add(await message(readDocument(word, async () => ({ ok: false, reason: 'damaged' }))))
      seen.add(await message(readDocument(pdf, async () => ({ ok: true, pages: ['', ''] }))))
      all.set(lang, seen)
      expect(seen.size, lang).toBe(reasons.length + 2)
    }
    expect(new Set([...all.values()].flatMap((s) => [...s])).size).toBe(4 * (reasons.length + 2))
  })

  it('never show what a library said', async () => {
    const raw = /No password given|Invalid PDF|zip file|stuk\.github|central directory|docx file\?/i
    for (const lang of UI_LANGS) {
      setLang(lang)
      for (const [name, data] of [
        ['raw1.pdf', makePdf({ pages: [['x']], userPassword: 'p' })],
        ['raw2.pdf', Buffer.from('junk')],
        ['raw3.docx', Buffer.from('junk')],
        ['raw4.docx', zip([['a.txt', 'x']])],
        ['raw5.docx', docx('<w:p/>').subarray(0, 100)]
      ] as const) {
        const m = await message(importDoc(await put(name, data)))
        expect(m).not.toBe('imported')
        expect(m).not.toMatch(raw)
      }
    }
  })

  it('list long runs of skipped pages briefly', async () => {
    setLang('en')
    const p = await put('many.pdf', 'x')
    const pages = Array.from({ length: 60 }, (_, i) => (i % 2 ? 'text' : ''))
    const { warning } = await readDocument(p, async () => ({ ok: true, pages }))
    expect(warning).toBe('Pages without text were skipped: 1, 3, 5, 7, 9, 11, 13, 15, 17, 19…. If they are scans, recognize them in a program with OCR.')
  })
})
