import { createDatabase } from '@plataforma/db'
import { queueFindingWorkflow } from '@/lib/finding-workflow'
import { isValidIanaTimezone } from '@plataforma/shared'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { apiErrorResponse, conflictResponse, invalidRequestResponse } from '@/lib/api-errors'
import { requireRole } from '@/lib/permissions'

const Body = z.object({
  action: z.enum(['create_draft', 'approve', 'snooze', 'revalidate', 'dismiss', 'link_revision']),
  supersedesFindingId: z.string().uuid().optional(),
  scheduledFor: z.string().datetime().optional(),
  timezone: z.string().trim().min(1).max(100).optional(),
  title: z.string().trim().min(1).max(180).optional(),
  caption: z.string().trim().min(1).max(4000).optional(),
  channel: z.enum(['instagram', 'threads']).optional(),
  format: z.enum(['feed', 'carousel', 'carrossel', 'stories', 'text', 'threads']).optional(),
  accountId: z.string().uuid().nullable().optional(),
  campaignId: z.string().uuid().nullable().optional(),
  reason: z.string().trim().max(1000).optional(),
  snoozeUntil: z.string().datetime().optional(),
  priority: z.enum(['P0', 'P1', 'P2', 'P3']).optional(),
  reviewMode: z.enum(['imediato', 'fila', 'rigoroso']).optional(),
}).strict()

const Id = z.string().uuid()

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  let user: Awaited<ReturnType<typeof requireRole>>
  try { user = await requireRole('operator') } catch (error) { return apiErrorResponse(error) }
  const parsed = Body.safeParse(await request.json().catch(() => null))
  const id = Id.safeParse((await params).id)
  if (!parsed.success || !id.success) return invalidRequestResponse('invalid_request')

  const data = parsed.data
  const tz = data.timezone ?? 'America/Sao_Paulo'
  if (data.scheduledFor) {
    const dt = new Date(data.scheduledFor)
    if (Number.isNaN(dt.getTime()) || dt.getTime() <= Date.now()) {
      return NextResponse.json({ error: 'scheduled_for_must_be_future', message: 'Escolha uma data e hora futuras.' }, { status: 400 })
    }
    if (!isValidIanaTimezone(tz)) {
      return NextResponse.json({ error: 'invalid_timezone', message: 'Fuso horário inválido.' }, { status: 400 })
    }
  }
  if (data.action === 'snooze' && data.snoozeUntil) {
    const dt = new Date(data.snoozeUntil)
    if (Number.isNaN(dt.getTime()) || dt.getTime() <= Date.now()) {
      return NextResponse.json({ error: 'snooze_until_must_be_future', message: 'Escolha uma data futura para adiar.' }, { status: 400 })
    }
  }

  const { pool } = createDatabase(process.env.DATABASE_URL!)
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    if (data.action === 'link_revision') await client.query('SELECT pg_advisory_xact_lock(18742061)')
    const finding = (await client.query<{
      id: string
      title: string
      summary: string | null
      source_url: string | null
      source_name: string | null
      pillar: string | null
      relevance_score: number
      action_status: 'pending' | 'approved' | 'dismissed' | 'snoozed' | 'draft_created'
      promoted_publication_id: string | null
      promoted_creative_id: string | null
      campaign_id: string | null
    }>(
      `SELECT id,title,summary,source_url,source_name,pillar,relevance_score,action_status,promoted_publication_id,promoted_creative_id,campaign_id
       FROM radar_findings WHERE id=$1 FOR UPDATE`,
      [id.data],
    )).rows[0]

    if (!finding) {
      await client.query('ROLLBACK')
      return NextResponse.json({ error: 'not_found', traceId: crypto.randomUUID() }, { status: 404 })
    }

    const actor = user.id ?? 'operator-unknown'

    if (data.action === 'link_revision') {
      const existingWorkflow = (await client.query('SELECT 1 FROM editorial.finding_workflows WHERE finding_id=$1 LIMIT 1', [id.data])).rowCount
      if (!data.supersedesFindingId || data.supersedesFindingId === id.data || !data.reason?.trim() || existingWorkflow) {
        await client.query('ROLLBACK')
        return invalidRequestResponse('revision_reference_and_reason_required')
      }
      const prior = (await client.query(`SELECT id FROM radar_findings WHERE id=$1 FOR UPDATE`, [data.supersedesFindingId])).rows[0]
      const cycle = (await client.query(`WITH RECURSIVE chain AS (
        SELECT id,supersedes_finding_id FROM radar_findings WHERE id=$1
        UNION SELECT f.id,f.supersedes_finding_id FROM radar_findings f JOIN chain c ON f.id=c.supersedes_finding_id
      ) SELECT 1 FROM chain WHERE id=$2 LIMIT 1`, [data.supersedesFindingId,id.data])).rowCount
      if (!prior || cycle) {
        await client.query('ROLLBACK')
        return conflictResponse('invalid_revision_reference')
      }
      await client.query(`UPDATE radar_findings SET supersedes_finding_id=$2,source_revision_reason=$3,
        decision_actor=$4,decided_at=now(),updated_at=now() WHERE id=$1`,
      [id.data,data.supersedesFindingId,data.reason,actor])
      await client.query('SELECT editorial.invalidate_finding_workflows($1,$2)', [data.supersedesFindingId,'linked_source_revision'])
      await client.query(`UPDATE radar_findings SET processed=true,action_status='dismissed',dismiss_reason=$2,
        decision_actor=$3,decided_at=now(),updated_at=now() WHERE id=$1`, [data.supersedesFindingId,data.reason,actor])
      await client.query(`INSERT INTO audit_log(actor_id,action,target,after) VALUES($1,'radar_finding.link_revision',$2,$3::jsonb)`,
      [actor,id.data,JSON.stringify({ supersedesFindingId: data.supersedesFindingId, reason: data.reason })])
      await client.query('COMMIT')
      return NextResponse.json({ findingId: id.data, supersedesFindingId: data.supersedesFindingId })
    }

    if (data.action === 'revalidate') {
      await client.query(
        `UPDATE radar_findings
         SET action_status='pending', processed=false, last_revalidated_at=now(), snooze_until=NULL, snooze_reason=NULL, decision_actor=$2, decided_at=now(), updated_at=now()
         WHERE id=$1`,
        [id.data, actor],
      )
      await client.query(
        `INSERT INTO audit_log(actor_id,action,target,after) VALUES($1,'radar_finding.revalidate',$2,$3::jsonb)`,
        [actor, id.data, JSON.stringify({ reason: data.reason ?? null })],
      )
      await client.query('COMMIT')
      return NextResponse.json({ findingId: id.data, status: 'pending', revalidated: true })
    }

    if (data.action === 'snooze') {
      if (finding.action_status === 'approved' || finding.action_status === 'draft_created') {
        await client.query('ROLLBACK')
        return conflictResponse('invalid_state')
      }
      const snoozeUntil = data.snoozeUntil ?? new Date(Date.now() + 24 * 60 * 60_000).toISOString()
      await client.query(
        `UPDATE radar_findings
         SET action_status='snoozed', snooze_until=$2::timestamptz, snooze_reason=$3, decision_actor=$4, decided_at=now(), updated_at=now()
         WHERE id=$1`,
        [id.data, snoozeUntil, data.reason ?? null, actor],
      )
      await client.query(
        `INSERT INTO audit_log(actor_id,action,target,after) VALUES($1,'radar_finding.snooze',$2,$3::jsonb)`,
        [actor, id.data, JSON.stringify({ snoozeUntil, reason: data.reason ?? null })],
      )
      await client.query('COMMIT')
      return NextResponse.json({ findingId: id.data, status: 'snoozed', snoozeUntil })
    }

    if (!['pending', 'snoozed'].includes(finding.action_status)) {
      if ((data.action === 'approve' || data.action === 'create_draft') && ['approved', 'draft_created'].includes(finding.action_status) && (finding.promoted_creative_id || finding.promoted_publication_id)) {
        const publication = finding.promoted_creative_id
          ? (await client.query(`SELECT * FROM editorial.unified_creatives WHERE id=$1`, [finding.promoted_creative_id])).rows[0] ?? null
          : (await client.query(`SELECT * FROM scheduled_publications WHERE id=$1`, [finding.promoted_publication_id])).rows[0] ?? null
        await client.query('ROLLBACK')
        return NextResponse.json({ findingId: id.data, status: finding.action_status, publication, replay: true })
      }
      if (data.action === 'dismiss' && finding.action_status === 'dismissed') {
        await client.query('ROLLBACK')
        return NextResponse.json({ findingId: id.data, status: 'dismissed', publication: null, replay: true })
      }
      await client.query('ROLLBACK')
      return conflictResponse('invalid_state')
    }

    if (data.action === 'create_draft' || data.action === 'approve') {
      const channel = data.channel ?? 'instagram'
      const format = data.format ?? (channel === 'threads' ? 'text' : 'feed')
      if ((channel === 'threads' && !['text','threads'].includes(format)) || (channel === 'instagram' && ['text','threads'].includes(format))) {
        await client.query('ROLLBACK')
        return NextResponse.json({ error: 'channel_format_mismatch' }, { status: 400 })
      }
      const workflow = await queueFindingWorkflow(client, finding, {
        channel, format, accountId: data.accountId, campaignId: data.campaignId,
        caption: data.caption, title: data.title, actor, approved: data.action === 'approve',
      })
      const status = data.action === 'create_draft' ? 'draft_created' : 'approved'
      await client.query(`UPDATE radar_findings SET processed=true,promoted_to_calendar=true,action_status=$2,
        promoted_creative_id=$3,decision_actor=$4,decided_at=now(),updated_at=now() WHERE id=$1`,
      [id.data,status,workflow.creativeId,actor])
      await client.query(`INSERT INTO audit_log(actor_id,action,target,after) VALUES($1,$2,$3,$4::jsonb)`,
        [actor,`radar_finding.${data.action}`,id.data,JSON.stringify(workflow)])
      await client.query('COMMIT')
      const publication = (await pool.query(`SELECT * FROM editorial.unified_creatives WHERE id=$1`, [workflow.creativeId])).rows[0]
      return NextResponse.json({ findingId: id.data, status, editorialState: 'awaiting_facts', publication, ...workflow })
    }

    await client.query(
      `UPDATE radar_findings
       SET processed=true, action_status='dismissed', dismiss_reason=$2, decision_actor=$3, decided_at=now(), updated_at=now()
       WHERE id=$1`,
      [id.data, data.reason ?? null, actor],
    )
    await client.query(
      `INSERT INTO audit_log(actor_id,action,target,after) VALUES($1,'radar_finding.dismiss',$2,$3::jsonb)`,
      [actor, id.data, JSON.stringify({ reason: data.reason ?? null, campaignId: data.campaignId ?? finding.campaign_id })],
    )
    await client.query('COMMIT')
    return NextResponse.json({ findingId: id.data, status: 'dismissed', publication: null })
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined)
    return apiErrorResponse(error)
  } finally {
    client.release()
  }
}
