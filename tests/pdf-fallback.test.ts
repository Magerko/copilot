import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import Module from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { extractText } from '../src/main/context/importers'
import { makePdf } from './helpers/make-pdf'

// pdfjs takes DOMMatrix and Path2D from @napi-rs/canvas, whose native module exists only for the platform npm ran on.
// A build without it must still read documents: extracting text never renders.
const M = Module as unknown as { _load(request: string, ...rest: unknown[]): unknown }
const load = M._load
const blocked: string[] = []
const printed: string[] = []
let dir: string

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'copilot-pdf-'))
  M._load = function (request, ...rest) {
    if (!request.startsWith('@napi-rs/canvas')) return load.call(this, request, ...rest)
    blocked.push(request)
    throw new Error('Cannot find native binding')
  }
  for (const k of ['warn', 'log'] as const) vi.spyOn(console, k).mockImplementation((...a) => void printed.push(a.join(' ')))
})
afterAll(async () => {
  M._load = load
  await rm(dir, { recursive: true, force: true })
})

const put = async (name: string, data: Buffer | string) => {
  const p = join(dir, name)
  await writeFile(p, data)
  return p
}

/** A Type3 font whose glyph is a bitmap, as older LaTeX makes them: pdfjs compiles such glyphs with DOMMatrix. */
function bitmapFontPdf(): string {
  const obj = (n: number, body: string) => `${n} 0 obj\n${body}\nendobj\n`
  const stream = (n: number, data: string) => obj(n, `<< /Length ${data.length} >>\nstream\n${data}\nendstream`)
  const glyph = '8 0 0 0 8 8 d1\nq 8 0 0 8 0 0 cm BI /W 8 /H 8 /IM true /BPC 1 /D [1 0] /F /AHx ID 183C7EFFFF7E3C18> EI Q'
  return [
    '%PDF-1.4\n',
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>'),
    obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>'),
    obj(3, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>'),
    obj(
      4,
      '<< /Type /Font /Subtype /Type3 /FontBBox [0 0 8 8] /FontMatrix [0.125 0 0 0.125 0 0] /CharProcs << /A 6 0 R >> /Encoding << /Type /Encoding /Differences [65 /A] >> /FirstChar 65 /LastChar 65 /Widths [8] /Resources << >> >>'
    ),
    stream(5, 'BT /F1 12 Tf 72 720 Td (AAA) Tj ET'),
    stream(6, glyph),
    'trailer << /Root 1 0 R >>\n%%EOF'
  ].join('')
}

describe('PDF import without @napi-rs/canvas', () => {
  it('still extracts text, with no DOMMatrix at all', async () => {
    expect(await extractText(join(__dirname, 'fixtures', 'cv.pdf'))).toContain('Senior Backend Engineer, PostgreSQL, Kafka')
    expect(await extractText(await put('ru.pdf', makePdf({ pages: [['Опыт: 5 лет Python'], ['Образование: МГУ']] })))).toMatch(
      /Опыт: 5 лет Python[\s\S]*Образование: МГУ/
    )
    expect(blocked).toContain('@napi-rs/canvas')
    expect((globalThis as { DOMMatrix?: unknown }).DOMMatrix).toBeUndefined()
  })

  it('still extracts text set in a bitmap font', async () => {
    expect(await extractText(await put('type3.pdf', bitmapFontPdf()))).toContain('AAA')
    // The glyph itself cannot be compiled here, which only matters for drawing it.
    expect(printed.join(' ')).toMatch(/Type3 font resource "A" is not available/)
  })
})
