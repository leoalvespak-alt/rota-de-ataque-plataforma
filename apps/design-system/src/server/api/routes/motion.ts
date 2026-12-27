import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { setCookie } from 'hono/cookie'
import { createHash, randomUUID } from 'node:crypto'
import { Readable } from 'node:stream'
import { z } from 'zod'
import { motionById, motionCatalog, motionIndex, motionReleaseRoot } from '@/server/motion/catalog'
import { inspectMotionMedia, MAX_MOTION_BYTES } from '@/server/motion/media'
import { privateMotionStorage } from '@/server/motion/storage'
import { createPilotSession, motionOwner, MOTION_PILOT_COOKIE, MOTION_PILOT_TTL, pilotOwnerForToken, verifyPilotSession } from '@/server/motion/pilot'
import { gsapConfirmed, publicationAudit } from '@/server/motion/publication'
import { isMediaRule, validateMotion, type MotionSelection } from '@/features/motion-library/contract'
import { ApiError } from './helpers'
import { getAuthenticatedUserId, rateLimit } from '../auth'
import { pool } from '../db'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const schema = process.env.DESIGN_SCHEMA === 'design' ? 'design' : 'public'
const table = (name: 'motion_assets' | 'motion_jobs' | 'motion_job_assets') => `"${schema}"."${name}"`
const selectionSchema = z.object({
  catalogVersion: z.string().max(20), aspect: z.enum(['9:16', '16:9', '4:5', '1:1']), renderer: z.enum(['hyperframes', 'remotion']),
  items: z.array(z.object({ id: z.string().max(180), order: z.number().int().positive(),
    params: z.record(z.string(), z.union([z.string().max(40000), z.number().finite()])) })).min(1).max(40),
})
const submitSchema = z.object({ selection: selectionSchema, assets: z.record(z.string(), z.string().uuid()) }).strict()
const hash = (data: string | Buffer) => createHash('sha256').update(data).digest('hex')
const jobId = (value: string) => { if (!z.string().uuid().safeParse(value).success) throw new ApiError(400, 'ID inválido.'); return value }
const publicJob = (row: Record<string, unknown>) => ({
  id: row.id, status: row.status, releaseId: row.release_id, selection: row.selection,
  result: row.result, error: row.error, cancelRequested: row.cancel_requested,
  createdAt: row.created_at, updatedAt: row.updated_at,
})
function requireRender() {
  if (process.env.MOTION_RENDER_ENABLED !== 'true') throw new ApiError(503, 'Render Motion ainda não liberado.')
  if (!gsapConfirmed()) throw new ApiError(503, 'Direitos de execução GSAP ainda não confirmados.')
}
function mediaReferences(selection: MotionSelection) {
  const refs = new Map<string, string>()
  for (const entry of selection.items) {
    const item = motionById.get(entry.id)
    if (!item) continue
    for (const [key, rule] of Object.entries(item.parameters)) {
      const value = entry.params[key]
      if (isMediaRule(rule) && typeof value === 'string' && value) {
        const previous = refs.get(value)
        if (previous && previous !== rule.type) throw new ApiError(400, 'Mídia usada com tipos diferentes.')
        refs.set(value, rule.type)
      }
    }
  }
  return refs
}
async function submit(owner: string, selection: MotionSelection, assets: Record<string, string>, key: string) {
  requireRender()
  if (selection.renderer === 'remotion' && process.env.MOTION_REMOTION_LICENSE_CONFIRMED !== 'true') {
    throw new ApiError(503, 'A licença de execução Remotion ainda precisa ser confirmada.')
  }
  const errors = validateMotion(selection, motionCatalog)
  if (errors.length) throw new ApiError(400, errors.join(' '))
  const refs = mediaReferences(selection)
  if (Object.keys(assets).length !== refs.size || [...refs.keys()].some(path => !assets[path])) {
    throw new ApiError(400, 'Envie as mídias referenciadas pela seleção.')
  }
  const requestHash = hash(JSON.stringify({ selection, assets: Object.entries(assets).sort() }))
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query('SELECT pg_advisory_xact_lock(741953210)')
    const existing = (await client.query(`SELECT * FROM ${table('motion_jobs')} WHERE owner_id=$1 AND idempotency_key=$2`, [owner, key])).rows[0]
    if (existing) {
      if (existing.request_hash !== requestHash) throw new ApiError(409, 'Chave de idempotência já usada com outra seleção.')
      await client.query('COMMIT'); return publicJob(existing)
    }
    const count = (await client.query(`SELECT count(*)::int AS total, count(*) FILTER (WHERE owner_id=$1)::int AS own
      FROM ${table('motion_jobs')} WHERE status IN ('queued','preparing','rendering','validating')`, [owner])).rows[0]
    if (count.total >= 10 || count.own >= 3) throw new ApiError(429, 'Fila cheia. Aguarde a conclusão de um job.')
    let totalBytes = 0
    const counted = new Set<string>()
    for (const [path, kind] of refs) {
      const asset = (await client.query(`SELECT id, kind, size_bytes FROM ${table('motion_assets')}
        WHERE id=$1 AND owner_id=$2 AND expires_at > now() FOR SHARE`, [assets[path], owner])).rows[0]
      if (!asset || asset.kind !== kind) throw new ApiError(400, `Mídia ausente ou incompatível: ${path}`)
      if (!counted.has(asset.id)) { totalBytes += Number(asset.size_bytes); counted.add(asset.id) }
    }
    if (totalBytes > 256 * 1024 * 1024) throw new ApiError(400, 'As mídias do job excedem 256 MiB.')
    const row = (await client.query(`INSERT INTO ${table('motion_jobs')}
      (owner_id,idempotency_key,request_hash,release_id,selection,asset_map)
      VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`, [owner, key, requestHash, motionCatalog.releaseId, selection, assets])).rows[0]
    for (const assetId of new Set(Object.values(assets))) {
      await client.query(`INSERT INTO ${table('motion_job_assets')}(job_id,asset_id) VALUES ($1,$2)`, [row.id, assetId])
      await client.query(`UPDATE ${table('motion_assets')} SET expires_at=GREATEST(expires_at,now()+interval '30 days') WHERE id=$1`, [assetId])
    }
    await client.query('COMMIT'); return publicJob(row)
  } catch (error) { await client.query('ROLLBACK'); throw error }
  finally { client.release() }
}

export const motionRoutes = new Hono()
  .use('*', async (c, next) => {
    const authenticated = getAuthenticatedUserId(c)
    const audience = process.env.MOTION_AUDIENCE ?? 'pilot'
    const allowed = (process.env.MOTION_ACCESS_USER_IDS ?? '').split(',').map(id => id.trim()).filter(Boolean)
    const owner = audience === 'all' ? authenticated : audience === 'pilot' ? verifyPilotSession(c, allowed) : null
    if (!owner && !(audience === 'pilot' && c.req.method === 'POST' && c.req.path.endsWith('/pilot'))) {
      throw new ApiError(403, 'Biblioteca Motion ainda não liberada para esta conta.')
    }
    c.set('motionOwner' as never, (owner ?? '') as never)
    await next()
  })
  .post('/pilot', rateLimit(5, 60_000), async c => {
    if (process.env.MOTION_AUDIENCE !== 'pilot') throw new ApiError(403, 'Acesso piloto indisponível.')
    const parsed = z.object({ token: z.string().max(256) }).strict().safeParse(await c.req.json().catch(() => null))
    const allowed = (process.env.MOTION_ACCESS_USER_IDS ?? '').split(',').map(id => id.trim()).filter(Boolean)
    const owner = parsed.success ? pilotOwnerForToken(parsed.data.token, allowed) : null
    const session = owner && createPilotSession(owner)
    if (!session) throw new ApiError(403, 'Código de acesso piloto inválido.')
    setCookie(c, MOTION_PILOT_COOKIE, session, { httpOnly: true, secure: process.env.NODE_ENV === 'production',
      sameSite: 'Strict', path: '/api/motion', maxAge: MOTION_PILOT_TTL })
    return c.json({ ok: true })
  })
  .get('/catalog', rateLimit(120, 60_000), c => c.json(motionIndex()))
  .get('/credits', rateLimit(60, 60_000), c => c.text(readFileSync(join(motionReleaseRoot, 'THIRD-PARTY-NOTICES.md'), 'utf8')))
  .get('/publication', rateLimit(30, 60_000), c => c.json(publicationAudit))
  .get('/catalog/:id', rateLimit(240, 60_000), c => {
    const item = motionById.get(c.req.param('id'))
    if (!item) throw new ApiError(404, 'Recurso Motion não encontrado.')
    return c.json({ item, releaseId: motionCatalog.releaseId })
  })
  .get('/inventory', rateLimit(60, 60_000), c => {
    const inventory = JSON.parse(readFileSync(join(motionReleaseRoot, 'library/import-inventory.json'), 'utf8')) as
      { source: string; upstreamId: string; category: string; status: string; reason: string }[]
    const pending = inventory.filter(item => ['pending', 'duplicate'].includes(item.status))
      .map(({ source, upstreamId, category, status, reason }) => ({ source, upstreamId, category, status, reason }))
    const rights = publicationAudit.items.filter(item => item.decision === 'pending')
      .map(item => ({ source: item.source, upstreamId: item.id, category: item.category, status: 'pending', reason: item.reason }))
    return c.json({ items: [...rights, ...pending] })
  })
  .get('/capabilities', c => c.json({
    preview: process.env.MOTION_PREVIEW_ENABLED === 'true' && gsapConfirmed(),
    render: process.env.MOTION_RENDER_ENABLED === 'true' && gsapConfirmed(),
    remotion: process.env.MOTION_REMOTION_LICENSE_CONFIRMED === 'true',
  }))
  .post('/uploads', rateLimit(20, 60_000), bodyLimit({
    maxSize: MAX_MOTION_BYTES + 1024 * 1024,
    onError: () => { throw new ApiError(413, 'Arquivo acima do limite.') },
  }), async c => {
    requireRender()
    const owner = motionOwner(c)
    const { client, bucket } = await privateMotionStorage()
    const body = await c.req.parseBody()
    const file = body.file
    if (!(file instanceof File)) throw new ApiError(400, 'Envie um arquivo.')
    const data = Buffer.from(await file.arrayBuffer())
    const info = await inspectMotionMedia(data, file.name)
    const id = randomUUID()
    const key = `motion/assets/${id}.${info.extension}`
    await client.putObject(bucket, key, data, data.length, { 'Content-Type': info.mime })
    try {
      await pool.query(`INSERT INTO ${table('motion_assets')}
        (id,owner_id,object_key,kind,mime_type,extension,sha256,size_bytes,metadata)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [id, owner, key, info.kind, info.mime, info.extension, hash(data), data.length, info.metadata])
    } catch (error) { await client.removeObject(bucket, key).catch(() => undefined); throw error }
    return c.json({ id, kind: info.kind }, 201)
  })
  .post('/jobs', rateLimit(12, 60_000), bodyLimit({
    maxSize: 2 * 1024 * 1024,
    onError: () => { throw new ApiError(413, 'Seleção acima do limite.') },
  }), async c => {
    const key = c.req.header('Idempotency-Key')
    if (!key || !/^[a-zA-Z0-9_-]{8,100}$/.test(key)) throw new ApiError(400, 'Chave de idempotência inválida.')
    const parsed = submitSchema.safeParse(await c.req.json().catch(() => null))
    if (!parsed.success) throw new ApiError(400, 'Seleção ou mídias inválidas.')
    return c.json(await submit(motionOwner(c), parsed.data.selection, parsed.data.assets, key), 201)
  })
  .get('/jobs', async c => {
    const rows = (await pool.query(`SELECT * FROM ${table('motion_jobs')} WHERE owner_id=$1 ORDER BY created_at DESC LIMIT 100`, [motionOwner(c)])).rows
    return c.json({ jobs: rows.map(publicJob) })
  })
  .get('/jobs/:id', async c => {
    const row = (await pool.query(`SELECT * FROM ${table('motion_jobs')} WHERE id=$1 AND owner_id=$2`, [jobId(c.req.param('id')), motionOwner(c)])).rows[0]
    if (!row) throw new ApiError(404, 'Job não encontrado.')
    return c.json(publicJob(row))
  })
  .post('/jobs/:id/cancel', async c => {
    const row = (await pool.query(`UPDATE ${table('motion_jobs')} SET cancel_requested=true,
      status=CASE WHEN status='queued' THEN 'canceled' ELSE status END, updated_at=now()
      WHERE id=$1 AND owner_id=$2 AND status IN ('queued','preparing','rendering','validating') RETURNING *`,
    [jobId(c.req.param('id')), motionOwner(c)])).rows[0]
    if (!row) throw new ApiError(404, 'Job ativo não encontrado.')
    return c.json(publicJob(row))
  })
  .post('/jobs/:id/retry', rateLimit(12, 60_000), async c => {
    const key = c.req.header('Idempotency-Key')
    if (!key || !/^[a-zA-Z0-9_-]{8,100}$/.test(key)) throw new ApiError(400, 'Chave de idempotência inválida.')
    const owner = motionOwner(c)
    const row = (await pool.query(`SELECT * FROM ${table('motion_jobs')} WHERE id=$1 AND owner_id=$2 AND status IN ('failed','canceled')`, [jobId(c.req.param('id')), owner])).rows[0]
    if (!row) throw new ApiError(404, 'Job encerrado não encontrado.')
    if (row.release_id !== motionCatalog.releaseId) throw new ApiError(409, 'A revisão do catálogo mudou. Importe e revise a seleção.')
    return c.json(await submit(owner, row.selection, row.asset_map, key), 201)
  })
  .get('/jobs/:id/download', async c => {
    const format = c.req.query('format') ?? 'mp4'
    if (!['mp4', 'srt', 'vtt'].includes(format)) throw new ApiError(400, 'Formato inválido.')
    const row = (await pool.query(`SELECT output_key, result FROM ${table('motion_jobs')}
      WHERE id=$1 AND owner_id=$2 AND status='ready' AND expires_at > now()`, [jobId(c.req.param('id')), motionOwner(c)])).rows[0]
    if (!row?.output_key) throw new ApiError(404, 'Vídeo indisponível.')
    const { client, bucket } = await privateMotionStorage()
    if (format !== 'mp4' && !row.result?.captions) throw new ApiError(404, 'Legenda indisponível.')
    const stream = await client.getObject(bucket, row.output_key.replace(/\.mp4$/, `.${format}`))
    return new Response(Readable.toWeb(stream) as ReadableStream, { headers: {
      'Content-Type': format === 'mp4' ? 'video/mp4' : format === 'vtt' ? 'text/vtt' : 'application/x-subrip',
      'Content-Disposition': `attachment; filename="motion-${c.req.param('id')}.${format}"`,
      'Cache-Control': 'private, no-store',
    } })
  })
