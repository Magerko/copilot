import { createHash } from 'node:crypto'

// Minimal PDF writer for importer tests: one non-embedded Helvetica font whose codes are mapped to
// Unicode through /Differences + /ToUnicode, so any text (including Cyrillic) round-trips.

const PAD = Buffer.from('28BF4E5E4E758A4164004E56FFFA01082E2E00B6D0683E802F0CA9FE6453697A', 'hex')

function rc4(key: Buffer, data: Buffer): Buffer {
  const s = Array.from({ length: 256 }, (_, i) => i)
  for (let i = 0, j = 0; i < 256; i++) {
    j = (j + s[i] + key[i % key.length]) & 255
    ;[s[i], s[j]] = [s[j], s[i]]
  }
  const out = Buffer.alloc(data.length)
  for (let k = 0, i = 0, j = 0; k < data.length; k++) {
    i = (i + 1) & 255
    j = (j + s[i]) & 255
    ;[s[i], s[j]] = [s[j], s[i]]
    out[k] = data[k] ^ s[(s[i] + s[j]) & 255]
  }
  return out
}

const md5 = (b: Buffer) => createHash('md5').update(b).digest()
const padPw = (pw: string) => Buffer.concat([Buffer.from(pw, 'latin1'), PAD]).subarray(0, 32)

export interface PdfOptions {
  /** Each inner array is one page; each string is one text line. */
  pages: string[][]
  /** Standard security handler, RC4 40-bit (V1/R2); opening needs this user password. */
  userPassword?: string
}

export function makePdf({ pages, userPassword }: PdfOptions): Buffer {
  const chars = [...new Set(pages.flat().join(''))]
  const code = new Map(chars.map((c, i) => [c, i + 1]))
  const hex4 = (c: string) => c.codePointAt(0)!.toString(16).padStart(4, '0')
  const cmap =
    '/CIDInit /ProcSet findresource begin 12 dict begin begincmap\n' +
    '/CMapName /Adobe-Identity-UCS def /CMapType 2 def\n' +
    '1 begincodespacerange <00> <FF> endcodespacerange\n' +
    `${chars.length} beginbfchar\n` +
    chars.map((c) => `<${code.get(c)!.toString(16).padStart(2, '0')}> <${hex4(c)}>`).join('\n') +
    '\nendbfchar\nendcmap CMapName currentdict /CMap defineresource pop end end'
  const diffs = chars.map((c) => `/uni${hex4(c).toUpperCase()}`).join(' ')

  const id = md5(Buffer.from('copilot-test-id'))
  const P = -4
  let fileKey: Buffer<ArrayBufferLike> | null = null
  let oEntry: Buffer<ArrayBufferLike> = Buffer.alloc(0)
  let uEntry: Buffer<ArrayBufferLike> = Buffer.alloc(0)
  if (userPassword !== undefined) {
    oEntry = rc4(md5(padPw('owner-' + userPassword)).subarray(0, 5), padPw(userPassword))
    const p = Buffer.alloc(4)
    p.writeInt32LE(P)
    fileKey = md5(Buffer.concat([padPw(userPassword), oEntry, p, id])).subarray(0, 5)
    uEntry = rc4(fileKey, PAD)
  }
  const objKey = (num: number) => {
    const n = Buffer.from([num & 255, (num >> 8) & 255, (num >> 16) & 255, 0, 0])
    return md5(Buffer.concat([fileKey!, n])).subarray(0, Math.min(fileKey!.length + 5, 16))
  }

  const objs: Buffer[] = [] // index 0 is object 1
  const stream = (num: number, dict: string, data: Buffer) => {
    const body = fileKey ? rc4(objKey(num), data) : data
    return Buffer.concat([
      Buffer.from(`${num} 0 obj\n<< ${dict} /Length ${body.length} >>\nstream\n`),
      body,
      Buffer.from('\nendstream\nendobj\n')
    ])
  }
  const plain = (num: number, body: string) => Buffer.from(`${num} 0 obj\n${body}\nendobj\n`)

  const pageNums = pages.map((_, i) => 6 + i * 2)
  objs.push(plain(1, '<< /Type /Catalog /Pages 2 0 R >>'))
  objs.push(plain(2, `<< /Type /Pages /Kids [${pageNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pages.length} >>`))
  objs.push(
    plain(
      3,
      `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding << /Type /Encoding /Differences [1 ${diffs}] >> /FirstChar 1 /LastChar ${chars.length} /Widths [${chars.map(() => 500).join(' ')}] /ToUnicode 4 0 R >>`
    )
  )
  objs.push(stream(4, '', Buffer.from(cmap, 'latin1')))
  objs.push(plain(5, '<< >>'))
  pages.forEach((lines, i) => {
    const num = pageNums[i]
    objs.push(
      plain(
        num,
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${num + 1} 0 R >>`
      )
    )
    const ops = lines
      .map((line, k) => {
        const h = [...line].map((c) => code.get(c)!.toString(16).padStart(2, '0')).join('')
        return `${k === 0 ? '72 720' : '0 -20'} Td <${h}> Tj`
      })
      .join('\n')
    objs.push(stream(num + 1, '', Buffer.from(`BT /F1 12 Tf
${ops}
ET`, 'latin1')))
  })
  const encNum = objs.length + 1
  if (fileKey) {
    objs.push(
      plain(
        encNum,
        `<< /Filter /Standard /V 1 /R 2 /O <${oEntry.toString('hex')}> /U <${uEntry.toString('hex')}> /P ${P} >>`
      )
    )
  }

  const parts: Buffer[] = [Buffer.from('%PDF-1.4\n')]
  const offsets: number[] = []
  let pos = parts[0].length
  for (const o of objs) {
    offsets.push(pos)
    parts.push(o)
    pos += o.length
  }
  const xref =
    `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')
  const trailer =
    `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R` +
    (fileKey ? ` /Encrypt ${encNum} 0 R /ID [<${id.toString('hex')}> <${id.toString('hex')}>]` : '') +
    ` >>\nstartxref\n${pos}\n%%EOF\n`
  parts.push(Buffer.from(xref + trailer))
  return Buffer.concat(parts)
}
