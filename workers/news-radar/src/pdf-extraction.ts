import { execFile } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'

const run = promisify(execFile)
const MAX_BYTES = 12 * 1024 * 1024
const MAX_PAGES = 8

export async function extractPdfPages(bytes: Buffer, signal?: AbortSignal): Promise<Array<{ page: number; text: string; method: 'text' | 'ocr' }>> {
  if (bytes.length > MAX_BYTES || bytes.subarray(0, 5).toString() !== '%PDF-') throw new Error('pdf_invalid')
  const dir = await mkdtemp(join(tmpdir(), 'rota-radar-pdf-'))
  try {
    const input = join(dir, 'source.pdf')
    await writeFile(input, bytes)
    const options = { timeout: 30000, maxBuffer: 4 * 1024 * 1024, signal, windowsHide: true }
    const { stdout } = await run('pdftotext', ['-layout','-f','1','-l',String(MAX_PAGES),input,'-'], options)
    const pages = stdout.split('\f')
    if (!pages.at(-1)?.trim()) pages.pop()
    const result: Array<{ page: number; text: string; method: 'text' | 'ocr' }> = []
    for (const [index, raw] of pages.slice(0, MAX_PAGES).entries()) {
      signal?.throwIfAborted()
      let text = raw.trim(), method: 'text' | 'ocr' = 'text'
      if (text.replace(/\s/gu, '').length < 40) {
        const prefix = join(dir, `page-${index + 1}`)
        await run('pdftoppm', ['-f',String(index + 1),'-l',String(index + 1),'-singlefile','-scale-to','1800','-png',input,prefix], options)
        text = (await run('tesseract', [`${prefix}.png`,'stdout','-l','por'], options)).stdout.trim()
        method = 'ocr'
      }
      if (text) result.push({ page: index + 1, text: text.slice(0, 12000), method })
    }
    return result
  } finally { await rm(dir, { recursive: true, force: true }) }
}

export async function fetchPdfEvidence(url: string, origin: string, signal?: AbortSignal): Promise<string> {
  const target = new URL(url)
  if (target.protocol !== 'https:' || target.origin !== origin || target.username || target.password) throw new Error('pdf_origin_invalid')
  const timeout = AbortSignal.timeout(90000)
  const response = await fetch(target, { redirect: 'error', signal: signal ? AbortSignal.any([signal,timeout]) : timeout })
  if (!response.ok || !response.body || Number(response.headers.get('content-length')) > MAX_BYTES) throw new Error('pdf_download_failed')
  const reader = response.body.getReader(), chunks: Buffer[] = []
  let size = 0
  for (;;) {
    const { done,value } = await reader.read()
    if (done) break
    size += value.length
    if (size > MAX_BYTES) { await reader.cancel(); throw new Error('pdf_download_limit') }
    chunks.push(Buffer.from(value))
  }
  const pages = await extractPdfPages(Buffer.concat(chunks), signal)
  return pages.map(p => `[PDF ${target.href} · página ${p.page} · ${p.method}]\n${p.text}`).join('\n')
}
