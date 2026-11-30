// This runs in the import process: it knows nothing about the interface language and returns reasons, not messages.

export interface ExtractJob {
  kind: 'pdf' | 'docx'
  data: Uint8Array
  maxChars: number
}

export type ExtractFailure = 'password' | 'damaged' | 'oldDoc' | 'tooLong' | 'tooBig' | 'timeout' | 'crashed'

/** PDF gives one string per page (empty for a page without text), DOCX a single one. */
export type ExtractResult = { ok: true; pages: string[] } | { ok: false; reason: ExtractFailure }

class Refusal extends Error {
  constructor(readonly reason: ExtractFailure) {
    super(reason)
  }
}

export async function extract(job: ExtractJob): Promise<ExtractResult> {
  try {
    const pages = job.kind === 'pdf' ? await pdfPages(job.data, job.maxChars) : [await docxText(job.data, job.maxChars)]
    return { ok: true, pages }
  } catch (e) {
    return { ok: false, reason: reasonOf(e) }
  }
}

function reasonOf(e: unknown): ExtractFailure {
  if (e instanceof Refusal) return e.reason
  const { name, message } = e instanceof Error ? e : { name: '', message: String(e) }
  if (name === 'PasswordException' || /encrypted zip/i.test(message)) return 'password'
  if (name === 'RangeError' && /allocation failed|invalid (string|array|typed array|array buffer) length/i.test(message)) return 'tooBig'
  return 'damaged'
}

async function pdfPages(data: Uint8Array, maxChars: number): Promise<string[]> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs')
  // pdfjs takes an Electron utility process for a browser and would start a Web Worker; with this set it parses in place.
  const scope = globalThis as { pdfjsWorker?: unknown }
  scope.pdfjsWorker ??= await import('pdfjs-dist/legacy/build/pdf.worker.mjs')
  // pdfjs 6 removed PDFDocumentProxy.destroy(); the loading task owns the cleanup now.
  const task = pdfjs.getDocument({
    // pdfjs does not take a Buffer.
    data: new Uint8Array(data),
    useSystemFonts: true,
    disableFontFace: true,
    isOffscreenCanvasSupported: false,
    isImageDecoderSupported: false
  } as never)
  const pages: string[] = []
  let chars = 0
  try {
    const doc = await task.promise
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i)
      const content = await page.getTextContent()
      let line = ''
      let lastY: number | null = null
      const lines: string[] = []
      for (const item of content.items as { str?: string; transform?: number[]; hasEOL?: boolean }[]) {
        if (typeof item.str !== 'string') continue
        const y = item.transform?.[5] ?? null
        if (lastY !== null && y !== null && Math.abs(y - lastY) > 2) {
          lines.push(line.trim())
          line = ''
        }
        line += item.str
        if (item.hasEOL) {
          lines.push(line.trim())
          line = ''
        }
        lastY = y
      }
      if (line.trim()) lines.push(line.trim())
      const text = lines.filter(Boolean).join('\n')
      chars += text.length
      if (chars > maxChars) throw new Refusal('tooLong')
      pages.push(text)
    }
  } finally {
    await task.destroy()
  }
  return pages
}

const OLE = [0xd0, 0xcf, 0x11, 0xe0]

async function docxText(data: Uint8Array, maxChars: number): Promise<string> {
  // Word keeps both a .doc and a password-protected .docx in this container instead of a zip.
  if (OLE.every((b, i) => data[i] === b)) throw new Refusal('oldDoc')
  const mammoth = await import('mammoth')
  const { value } = await mammoth.extractRawText({ buffer: Buffer.from(data.buffer, data.byteOffset, data.byteLength) })
  if (value.length > maxChars) throw new Refusal('tooLong')
  return value
}
