import JSZip from 'jszip'
import { XMLParser } from 'fast-xml-parser'
import type { NewsSource } from './index.js'
import type { SourceEntry } from './sources.js'

const ORIGIN = 'https://inlabs.in.gov.br'
const MAX_ARCHIVE = 80 * 1024 * 1024
const MAX_XML = 5 * 1024 * 1024
const parser = new XMLParser({ ignoreAttributes: false, processEntities: false, parseTagValue: false,
  stopNodes: ['*.Texto', '*.Ementa', '*.Titulo', '*.Identifica'] })
const plain = (value: unknown): string => typeof value === 'string'
  ? value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gu, '$1').replace(/<[^>]*>/gu, ' ').replace(/&amp;/gu, '&').replace(/&quot;/gu, '"').replace(/&nbsp;/gu, ' ').replace(/\s+/gu, ' ').trim() : ''
const slug = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/gu, '').toLowerCase().replace(/[^a-z0-9]+/gu, '-').replace(/^-|-$/gu, '').slice(0, 120)

export function parseInlabsArticle(xml: string, date: string): SourceEntry | null {
  if (xml.length > MAX_XML || !/^\d{4}-\d{2}-\d{2}$/u.test(date)) return null
  const root = parser.parse(xml) as { article?: Record<string, unknown> }
  const article = root.article
  if (!article || typeof article !== 'object') return null
  const id = plain(article['@_idMateria'] ?? article['@_id'] ?? article['@_id_materia'])
  const title = plain(article.Titulo) || plain(article.Identifica)
  const summary = plain(article.Ementa)
  const body = plain(article.Texto)
  if (!/^\d{5,20}$/u.test(id) || !title || !body || !/concurso|edital|nomea[cç][aã]o|retifica[cç][aã]o|suspens[aã]o/iu.test(title + ' ' + summary)) return null
  const urlTitle = plain(article['@_urlTitle'])
  const path = urlTitle && /^[a-z0-9-]+$/u.test(urlTitle) ? urlTitle : `${slug(title)}-${id}`
  const link = `https://www.in.gov.br/web/dou/-/${path}`
  const page = plain(article['@_numberPage'])
  return { title, link, guid: `inlabs:${id}`, publishedAt: date, description: summary || null,
    content: [plain(article.Identifica), page ? `Página: ${page}` : '', body].filter(Boolean).join('\n') }
}

async function boundedBody(response: Response): Promise<Buffer> {
  if (Number(response.headers.get('content-length')) > MAX_ARCHIVE || !response.body) throw new Error('inlabs_archive_limit')
  const reader = response.body.getReader(), chunks: Buffer[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > MAX_ARCHIVE) { await reader.cancel(); throw new Error('inlabs_archive_limit') }
    chunks.push(Buffer.from(value))
  }
  return Buffer.concat(chunks)
}

/** Piloto DO1. A conta deve ser autorizada e configurada pelo operador. */
export async function fetchInlabs(source: NewsSource, signal?: AbortSignal, fetchImpl: typeof fetch = fetch) {
  if (source.url !== `${ORIGIN}/`) throw new Error('inlabs_source_invalid')
  const email = process.env.INLABS_EMAIL, password = process.env.INLABS_PASSWORD
  if (!email || !password) throw new Error('inlabs_credentials_unavailable')
  const requestSignal = signal ? AbortSignal.any([signal, AbortSignal.timeout(120000)]) : AbortSignal.timeout(120000)
  const login = await fetchImpl(`${ORIGIN}/logar.php`, { method: 'POST', redirect: 'manual',
    headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ email, password }), signal: requestSignal })
  const cookie = login.headers.getSetCookie().map(value => value.split(';', 1)[0]).find(value => value?.startsWith('inlabs_session_cookie='))
  if (!cookie) throw new Error('inlabs_authentication_failed')
  const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date())
  const response = await fetchImpl(`${ORIGIN}/index.php?p=${date}&dl=${date}-DO1.zip`, {
    redirect: 'error', headers: { cookie, origem: '736372697074' }, signal: requestSignal })
  if (response.status === 404) return { entries: [], etag: null, lastModified: null, notModified: false, pages: 0 }
  if (!response.ok) throw new Error(`inlabs_download_http_${response.status}`)
  const zip = await JSZip.loadAsync(await boundedBody(response))
  const files = Object.values(zip.files).filter(file => !file.dir && file.name.toLowerCase().endsWith('.xml'))
  if (!files.length || files.length > 30000) throw new Error('inlabs_archive_invalid')
  const entries: SourceEntry[] = []
  let expanded = 0
  for (const file of files) {
    requestSignal.throwIfAborted()
    const size = (file as unknown as { _data?: { uncompressedSize?: number } })._data?.uncompressedSize
    if (!size || size > MAX_XML) continue
    expanded += size
    if (expanded > 200 * 1024 * 1024) throw new Error('inlabs_expanded_archive_limit')
    const item = parseInlabsArticle(await file.async('string'), date)
    if (item) entries.push(item)
  }
  return { entries, etag: null, lastModified: null, notModified: false, pages: 1 }
}
