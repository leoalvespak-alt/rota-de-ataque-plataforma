import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright'
import sharp from 'sharp'
import { Client } from 'minio'
import type { Pool } from 'pg'
import type { TaskHandler } from '@plataforma/task-runtime'
import { updatePlanBatchProgress } from './plan-item-workflow.js'
import { pilotLimits } from './pilot-limits.js'

type Card = { templateId: string; elements: Record<string, unknown>; darkMode: boolean }
type EditorialDocument = { campaigns: Array<{ artifacts: Array<{ kind: string; cards: Card[] }> }> }
const escapeHtml = (value: unknown) => String(value ?? '').replace(/[&<>"']/gu, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

const kitFile = (name: string) => readFileSync(new URL(`../assets/rota-painel/${name}`, import.meta.url))
const embedded = (name: string, mime: string) => `data:${mime};base64,${kitFile(name).toString('base64')}`
const kitCss = kitFile('base.css').toString('utf8').replace(/@font-face\s*\{[^}]*\}/gu, '') +
  kitFile('estilos/painel-oficial.css').toString('utf8') + `
  @font-face{font-family:Rajdhani;src:url('${embedded('fonts/Rajdhani-Bold.ttf','font/ttf')}');font-weight:700}
  @font-face{font-family:'IBM Plex Sans';src:url('${embedded('fonts/IBMPlexSans.ttf','font/ttf')}');font-weight:100 700}
  @font-face{font-family:'Space Grotesk';src:url('${embedded('fonts/SpaceGrotesk.ttf','font/ttf')}');font-weight:300 700}
  @font-face{font-family:'IBM Plex Mono';src:url('${embedded('fonts/IBMPlexMono-Medium.ttf','font/ttf')}');font-weight:400 500}
  @font-face{font-family:'IBM Plex Mono';src:url('${embedded('fonts/IBMPlexMono-SemiBold.ttf','font/ttf')}');font-weight:600 700}
  html,body{margin:0;padding:0;overflow:hidden}
  .card.story .area{top:250px;bottom:250px}
  .card.story .rodape{bottom:250px}
  .area{overflow:visible}
`

export function editorialCardHtml(card: Card, height: number, index: number, count: number): string {
  const e = card.elements
  const title = escapeHtml(e.title), subtitle = escapeHtml(e.subtitle), eyebrow = escapeHtml(e.sourceName ?? e.eyebrow)
  const source = e.sourceName ? `<p class="po-fonte">${escapeHtml(e.sourceName)}</p>` : ''
  const story = height === 1920
  const cover = index === 0
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><style>${kitCss}</style></head><body>
    <section class="card po ${cover ? 'po-capa c9' : ''} ${story ? 'story' : ''}" data-bg="creme" data-estilo="painel-oficial" data-variante="${cover ? 'C9' : 'texto'}" data-arquivo="card-${index + 1}">
      <div class="area"><div class="topo-orgao"><p class="po-kicker">${eyebrow}</p></div>
      <h1 class="po-titulo" data-papel="titulo">${title}</h1><p class="po-corpo" data-papel="corpo">${subtitle}</p>${source}</div>
      <div class="rodape"><img class="logo" src="${embedded('assets/logo-rota.png','image/png')}" alt="Rota de Ataque">${!story && count > 1 && index < count - 1 ? '<span class="deslize">Deslize →</span>' : ''}</div>
    </section></body></html>`
}

export async function renderEditorialCards(project: EditorialDocument, height: number, signal: AbortSignal) {
  const cards = project.campaigns[0]?.artifacts[0]?.cards
  if (!cards?.length || cards.length > 10 || ![1350, 1920].includes(height)) throw new Error('invalid_render_document')
  const browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
    args: ['--no-sandbox', '--disable-dev-shm-usage'], timeout: 30000 })
  try {
    const page = await browser.newPage({ viewport: { width: 1080, height }, deviceScaleFactor: 1 })
    await page.route('**/*', route => route.abort())
    const results: Array<{ buffer: Buffer; width: number; height: number; altText: string }> = []
    for (const [index, card] of cards.entries()) {
      if (signal.aborted) throw new Error('render_aborted')
      await page.setContent(editorialCardHtml(card, height, index, cards.length), { waitUntil: 'load', timeout: 15000 })
      await page.evaluate(() => document.fonts.ready)
      const fits = await page.locator('.area').evaluate(el => {
        const rect = el.getBoundingClientRect()
        const children = [...el.children].map(child => child.getBoundingClientRect())
        const footer = document.querySelector('.rodape')!.getBoundingClientRect()
        return children.every(child => child.left >= 72 && child.right <= 1008 && child.top >= rect.top - 1 &&
          child.bottom <= Math.min(rect.bottom, footer.top - 12) + 1) && el.scrollWidth <= el.clientWidth + 1
      })
      if (!fits) throw new Error(`visual_overflow:${index + 1}`)
      const buffer = await page.screenshot({ type: 'png', timeout: 15000 })
      const meta = await sharp(buffer).metadata()
      if (meta.width !== 1080 || meta.height !== height || meta.format !== 'png') throw new Error('invalid_render_dimensions')
      results.push({ buffer, width: meta.width, height: meta.height, altText: String(card.elements.title ?? '').slice(0, 1000) })
    }
    return results
  } finally { await browser.close() }
}

export function createCreativeRenderTaskHandler(pool: Pool): TaskHandler {
  return async (request, context) => {
    const { creativeId, deliveryId, projectId, revision, planItemId, jobId } = request.payload as {
      creativeId?: string; deliveryId?: string; projectId?: string; revision?: number; planItemId?: string; jobId?: string }
    if (!creativeId || !deliveryId || !projectId || !revision) throw new Error('invalid_render_request')
    const row = (await pool.query<{ document: EditorialDocument; format: string; editorial_state: string }>(
      `SELECT p.document,c.format,c.editorial_state FROM design.editorial_projects p
       JOIN public.creative_bridge_deliveries d ON d.id=p.delivery_id
       JOIN editorial.unified_creatives c ON c.id=d.variant_id
       WHERE p.id=$1 AND d.id=$2 AND c.id=$3 AND c.revision=$4 AND p.editorial_revision=$4`, [projectId, deliveryId, creativeId, revision],
    )).rows[0]
    if (!row || row.editorial_state !== 'producing') {
      if (planItemId && jobId) await updatePlanBatchProgress(pool,planItemId,jobId)
      return { result: { skipped: true, reason: 'superseded_or_processed' } }
    }
    if (jobId && !(await pool.query(`SELECT id FROM editorial.generation_jobs WHERE id=$1 AND status='active'`, [jobId])).rowCount)
      return { result: { skipped: true, reason: 'batch_paused_or_cancelled' } }
    const { S3_ENDPOINT, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, S3_BUCKET, S3_PUBLIC_BASE_URL } = process.env
    if (!S3_ENDPOINT || !S3_ACCESS_KEY_ID || !S3_SECRET_ACCESS_KEY || !S3_BUCKET || !S3_PUBLIC_BASE_URL ||
        !S3_PUBLIC_BASE_URL.startsWith('https://')) throw new Error('render_storage_unavailable')
    const endpoint = new URL(S3_ENDPOINT.includes('://') ? S3_ENDPOINT : `https://${S3_ENDPOINT}`)
    const storage = new Client({ endPoint: endpoint.hostname, port: Number(endpoint.port || (endpoint.protocol === 'https:' ? 443 : 80)),
      useSSL: endpoint.protocol === 'https:', accessKey: S3_ACCESS_KEY_ID, secretKey: S3_SECRET_ACCESS_KEY })
    const rendered = await renderEditorialCards(row.document, row.format.includes('story') ? 1920 : 1350, context.signal)
    const objects = []
    for (const [i, image] of rendered.entries()) {
      const checksum = createHash('sha256').update(image.buffer).digest('hex')
      const key = `creative-bridge/${checksum.slice(0, 2)}/${checksum}.png`
      await storage.putObject(S3_BUCKET, key, image.buffer, image.buffer.length, { 'Content-Type': 'image/png' })
      const hash = createHash('sha256')
      for await (const part of await storage.getObject(S3_BUCKET, key)) hash.update(part as Buffer)
      if (hash.digest('hex') !== checksum) throw new Error('render_storage_checksum_mismatch')
      objects.push({ key, checksum, width: image.width, height: image.height, size: image.buffer.length,
        alt: image.altText, order: i + 1, ref: `${S3_PUBLIC_BASE_URL.replace(/\/$/u, '')}/${key}` })
    }
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const locked = await client.query(`SELECT id FROM editorial.unified_creatives WHERE id=$1 AND revision=$2 AND editorial_state='producing' FOR UPDATE`, [creativeId, revision])
      if (!locked.rowCount) { await client.query('ROLLBACK'); return { result: { skipped: true, reason: 'superseded' } } }
      if (jobId && !(await client.query(`SELECT id FROM editorial.generation_jobs WHERE id=$1 AND status='active' FOR SHARE`, [jobId])).rowCount) {
        await client.query('ROLLBACK'); return { result: { skipped: true, reason: 'batch_paused_or_cancelled' } }
      }
      const manifest = []
      for (const o of objects) {
        const receipt = (await client.query<{ id: string }>(`INSERT INTO design.creative_upload_receipts
          (delivery_id,project_id,revision,actor_id,object_key,storage_ref,filename,media_order,mime_type,width,height,checksum,size_bytes,alt_text)
          VALUES($1,$2,$3,'editorial-executor',$4,$5,$6,$7,'image/png',$8,$9,$10,$11,$12) RETURNING id`,
        [deliveryId, projectId, revision, o.key, o.ref, `card-${o.order}.png`, o.order, o.width, o.height, o.checksum, o.size, o.alt])).rows[0]!
        manifest.push({ receiptId: receipt.id, objectId: o.key, storageRef: o.ref, filename: `card-${o.order}.png`, order: o.order,
          mimeType: 'image/png', width: o.width, height: o.height, checksum: o.checksum, sizeBytes: o.size, altText: o.alt })
      }
      const targetMinutes = pilotLimits().reviewTargetMinutes
      await client.query(`UPDATE editorial.unified_creatives SET media_asset_ref=$2,media_manifest=$3::jsonb,
        payload=COALESCE(payload,'{}'::jsonb) || jsonb_build_object('visual_qa',jsonb_build_object('revision',$4::int,'passed',true),
          'review_timing',jsonb_build_object('elapsed_seconds',EXTRACT(EPOCH FROM now()-created_at)::int,
          'target_minutes',$5::int,'within_target',now()-created_at <= make_interval(mins=>$5::int))),
        editorial_state='awaiting_review',status='ready_for_approval',state_reason='render_verified',updated_at=now() WHERE id=$1`,
      [creativeId, objects[0]!.ref, JSON.stringify(manifest), revision, targetMinutes])
      await client.query(`INSERT INTO editorial.editorial_state_transitions(creative_id,from_state,to_state,command,actor_id,revision,metadata)
        VALUES($1,'producing','awaiting_review','generate_draft','editorial-executor',$2,$3::jsonb)`, [creativeId, revision, JSON.stringify({ deliveryId, projectId })])
      await client.query(`INSERT INTO review_inbox(item_type,item_ref_id,reason,suggested_action,context)
        VALUES('content_variant',$1,'Arte gerada e validada para revisão humana',$2::jsonb,$3::jsonb)`,
      [creativeId, JSON.stringify({ action: 'review', revision }), JSON.stringify({ deliveryId, projectId, revision })])
      if (planItemId) await client.query(`UPDATE editorial.editorial_plan_items SET status='draft_ready',updated_at=now() WHERE id=$1`, [planItemId])
      await client.query('COMMIT')
      if (planItemId && jobId) await updatePlanBatchProgress(pool,planItemId,jobId)
      return { result: { ok: true, creativeId, revision, cards: manifest.length } }
    } catch (error) { await client.query('ROLLBACK').catch(() => undefined); throw error }
    finally { client.release() }
  }
}
