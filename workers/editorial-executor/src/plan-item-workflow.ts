import { createHash, randomUUID } from 'node:crypto'
import type { Pool } from 'pg'
import { COPY_MATRIX_VERSION, extractFactualPacket, makeEditorialProjectDocument } from '@plataforma/shared'

export async function preparePlanItem(pool: Pool, itemId: string, jobId: string | null): Promise<string> {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const row = (await client.query<{ id: string; plan_id: string; campaign_id: string; thesis_id: string; title: string;
      description: string; core_statement: string; version: number; updated_at: Date; format: string; cta: string | null; status: string }>(
      `SELECT i.id,i.plan_id,p.campaign_id,i.thesis_id,t.title,t.description,t.core_statement,t.version,t.updated_at,i.format,i.cta,i.status
       FROM editorial.editorial_plan_items i JOIN editorial.editorial_plans p ON p.id=i.plan_id
       JOIN editorial.theses t ON t.id=i.thesis_id WHERE i.id=$1 FOR UPDATE OF i`, [itemId],
    )).rows[0]
    if (!row) throw new Error('plan_item_missing')
    if (jobId && !(await client.query(`SELECT id FROM editorial.generation_jobs WHERE id=$1 AND plan_id=$2 AND status='active' FOR SHARE`, [jobId,row.plan_id])).rowCount)
      throw new Error('batch_not_active')
    const previous = (await client.query<{ id: string }>(`SELECT id FROM editorial.unified_creatives
      WHERE plan_item_id=$1 AND origin='automation' ORDER BY created_at LIMIT 1`, [itemId])).rows[0]
    if (previous) { await client.query('COMMIT'); return previous.id }
    const statement = row.core_statement?.trim() || row.description?.trim()
    if (!statement) throw new Error('thesis_content_required')
    const isText = ['text','texto','threads','threads_text'].includes(row.format)
    const story = ['story','stories','instagram_story'].includes(row.format)
    const carousel = ['carousel','carrossel','instagram_carousel'].includes(row.format)
    const format = isText ? 'threads_text' : story ? 'instagram_story' : carousel ? 'instagram_carousel' : 'instagram_feed'
    const channel = isText ? 'threads' : 'instagram'
    const hash = createHash('sha256').update(JSON.stringify([row.thesis_id,row.version,row.title,statement])).digest('hex')
    const packet = extractFactualPacket({ title: row.title, body: statement, sourceUrl: `urn:rota:thesis:${row.thesis_id}`,
      sourceName: 'Tese editorial', contentHash: hash, publishedAt: row.updated_at.toISOString() })
    packet.claims.push({ field: 'thesis', value: row.thesis_id, excerpt: statement.slice(0,600), sourceVersionHash: hash })
    packet.requiresHumanReview = true
    const caption = [row.title,statement,row.cta].filter(Boolean).join('\n\n')
    if (caption.length > 2200) throw new Error('thesis_copy_exceeds_channel_limit')
    const slides = carousel ? [{ role: 'cover', title: row.title, body: '' }, { role: 'content', title: 'Ponto central', body: statement }]
      : [{ role: 'cover', title: row.title, body: statement }]
    const contentId = randomUUID(), creativeId = randomUUID(), deliveryId = randomUUID(), projectId = randomUUID(), correlation = randomUUID()
    await client.query(`INSERT INTO editorial.content_items(id,campaign_id,thesis_id,plan_item_id,hook,angle,brand_voice_version,status,origin,format,copy_data)
      VALUES($1,$2,$3,$4,$5,$6,$7,'producing','automation',$8,$9::jsonb)`, [contentId,row.campaign_id,row.thesis_id,itemId,row.title,statement,
      COPY_MATRIX_VERSION,format,JSON.stringify({ caption, slides, factualPacket: packet, thesisVersion: row.version })])
    await client.query(`INSERT INTO editorial.unified_creatives(id,campaign_id,thesis_id,plan_item_id,content_item_id,title,caption,channel,format,
      status,editorial_state,origin,copy_data,payload) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'automation',$12::jsonb,$12::jsonb)`,
    [creativeId,row.campaign_id,row.thesis_id,itemId,contentId,row.title,caption,channel,format,isText ? 'ready_for_approval' : 'producing',
      isText ? 'awaiting_review' : 'producing',JSON.stringify({ caption, slides, factualPacket: packet, matrixVersion: COPY_MATRIX_VERSION })])
    const payload = { schema_version: '2.0', content_item_id: contentId, variant_id: creativeId, opportunity_id: null,
      campaign_id: row.campaign_id, thesis: row.title, topic: row.title, hook: row.title, copy: caption, cta: row.cta,
      format, slide_structure: slides, media_requirements: { width: 1080, height: story ? 1920 : 1350, reviewRequired: true },
      template_recommendation: story ? 'st-headline' : carousel ? 'cr-cover' : 'fd-headline', source_references: [],
      correlation_id: correlation, revision: 1, design_project_id: projectId }
    await client.query(`INSERT INTO public.creative_bridge_deliveries(id,content_item_id,variant_id,schema_version,correlation_id,payload)
      VALUES($1,$2,$3,'2.0',$4,$5::jsonb)`, [deliveryId,contentId,creativeId,correlation,JSON.stringify(payload)])
    const document = makeEditorialProjectDocument(projectId,payload,randomUUID)
    await client.query(`INSERT INTO design.editorial_projects(id,delivery_id,editorial_revision,document,updated_by)
      VALUES($1,$2,1,$3::jsonb,'editorial-executor')`, [projectId,deliveryId,JSON.stringify(document)])
    await client.query(`INSERT INTO design.editorial_project_versions(project_id,document_version,editorial_revision,document,updated_by)
      VALUES($1,1,1,$2::jsonb,'editorial-executor')`, [projectId,JSON.stringify(document)])
    if (!isText) await client.query(`INSERT INTO editorial.task_runs(task_name,idempotency_key,payload,status,lane,priority,max_attempts,item_id)
      VALUES('creative.render',$1,$2::jsonb,'accepted','heavy',35,3,$3) ON CONFLICT(idempotency_key) DO NOTHING`,
    [`creative.render:${creativeId}:1`,JSON.stringify({ creativeId,deliveryId,projectId,revision: 1,planItemId: itemId,jobId }),creativeId])
    await client.query(`UPDATE editorial.editorial_plan_items SET status=$2,updated_at=now() WHERE id=$1`,
      [itemId,isText ? 'draft_ready' : 'generating'])
    await client.query('COMMIT'); return creativeId
  } catch (error) { await client.query('ROLLBACK').catch(() => undefined); throw error }
  finally { client.release() }
}

export async function updatePlanBatchProgress(pool: Pool, planItemId: string, jobId: string | null) {
  if (!jobId) return
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    // A segunda consulta vê as alterações confirmadas pelos outros renders após obter o lock.
    const locked = await client.query(`SELECT j.id FROM editorial.generation_jobs j
      JOIN editorial.editorial_plan_items i ON i.plan_id=j.plan_id
      WHERE j.id=$1 AND i.id=$2 AND j.status IN ('pending','active') FOR UPDATE OF j`, [jobId,planItemId])
    if (locked.rowCount) {
      await client.query(`WITH done AS (
        UPDATE editorial.generation_jobs j SET status='completed',completed_at=now()
        WHERE j.id=$1 AND j.status IN ('pending','active') AND NOT EXISTS (
          SELECT 1 FROM editorial.editorial_plan_items i WHERE i.plan_id=j.plan_id AND i.status<>'draft_ready'
        ) RETURNING j.plan_id
      ) UPDATE editorial.editorial_plans p SET status='ready_for_review',updated_at=now()
        FROM done WHERE p.id=done.plan_id`, [jobId])
    }
    await client.query('COMMIT')
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined)
    throw error
  } finally { client.release() }
}
