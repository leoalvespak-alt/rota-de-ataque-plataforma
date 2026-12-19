import { createDatabase, editorialTable } from '@plataforma/db'
import { isValidIanaTimezone } from '@plataforma/shared'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { apiErrorResponse, conflictResponse, invalidRequestResponse } from '@/lib/api-errors'
import { requireRole } from '@/lib/permissions'

const Body = z.object({
  action: z.enum(['create_draft', 'approve', 'snooze', 'revalidate', 'dismiss']),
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

    const actor = user.email ?? 'unknown'
    const creativesTable = editorialTable('unified_creatives')
    const transitionsTable = editorialTable('editorial_state_transitions')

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
          ? (await client.query(`SELECT * FROM ${creativesTable} WHERE id=$1`, [finding.promoted_creative_id])).rows[0] ?? null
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

    let publication: Record<string, unknown> | null = null
    if (data.action === 'create_draft' || data.action === 'approve') {
      const channel = data.channel ?? 'instagram'
      const format = data.format ?? (channel === 'threads' ? 'text' : 'feed')
      const priority = data.priority ?? (finding.relevance_score >= 0.8 ? 'P1' : 'P2')
      const reviewMode = data.reviewMode ?? 'fila'
      const queueReason = reviewMode === 'imediato' && finding.relevance_score >= 0.8
        ? `${priority} · notícia de alta relevância — prioridade na fila`
        : `${priority} · rascunho criado a partir do Radar aguardando arte e revisão`

      // Never auto-schedule without media, account, and explicit human piece approval.
      const missingReasons: string[] = []
      if (!data.accountId) missingReasons.push('missing_account')
      if (channel === 'instagram') missingReasons.push('missing_media')
      if (data.action === 'create_draft' || missingReasons.length > 0) {
        missingReasons.push('awaiting_piece_approval')
      }
      const nextEditorialState = 'awaiting_review'
      const nextLegacyStatus = 'draft'
      const blockedReason = missingReasons.length > 0 ? [...new Set(missingReasons)].join(',') : null

      publication = (await client.query<Record<string, unknown>>(
        `INSERT INTO ${creativesTable}(
           title, caption, channel, format, pillar, scheduled_for, timezone,
           status, editorial_state, revision, origin, curation_status,
           campaign_id, account_id, finding_id, blocked_reason, state_reason, copy_data
         )
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,1,'radar','pending',$10,$11,$12,$13,$14,$15::jsonb)
         RETURNING *`,
        [
          data.title ?? finding.title,
          data.caption ?? finding.summary ?? finding.title,
          channel,
          format,
          finding.pillar,
          data.scheduledFor ?? null,
          tz,
          nextLegacyStatus,
          nextEditorialState,
          data.campaignId ?? finding.campaign_id,
          data.accountId ?? null,
          id.data,
          blockedReason,
          data.action === 'create_draft' ? 'draft_from_radar' : 'pauta_approved_awaiting_media',
          JSON.stringify({
            pillar: finding.pillar,
            source: 'radar',
            findingId: id.data,
            sourceUrl: finding.source_url,
            sourceName: finding.source_name,
            priority,
            reviewMode,
            queueReason,
            timezone: tz,
          }),
        ],
      )).rows[0] ?? null

      if (publication?.id) {
        await client.query(
          `INSERT INTO ${transitionsTable}(creative_id,from_state,to_state,command,actor_id,revision,reason,destination,metadata)
           VALUES($1,NULL,$2,$3,$4,1,$5,$6,$7::jsonb)`,
          [
            publication.id,
            nextEditorialState,
            data.action === 'create_draft' ? 'generate_draft' : 'decide_pauta',
            actor,
            data.reason ?? queueReason,
            channel,
            JSON.stringify({ findingId: id.data, blockedReason }),
          ],
        )
      }

      const nextFindingStatus = data.action === 'create_draft' ? 'draft_created' : 'approved'
      await client.query(
        `UPDATE radar_findings
         SET processed=true, promoted_to_calendar=true, action_status=$2, promoted_creative_id=$3, decision_actor=$4, decided_at=now(), updated_at=now()
         WHERE id=$1`,
        [id.data, nextFindingStatus, publication?.id ?? null, actor],
      )

      await client.query(
        `INSERT INTO audit_log(actor_id,action,target,after) VALUES($1,$2,$3,$4::jsonb)`,
        [actor, `radar_finding.${data.action}`, id.data, JSON.stringify({ publicationId: publication?.id ?? null, blockedReason, reason: data.reason ?? null, campaignId: data.campaignId ?? finding.campaign_id })],
      )
      await client.query('COMMIT')
      return NextResponse.json({
        findingId: id.data,
        status: nextFindingStatus,
        editorialState: nextEditorialState,
        blockedReason,
        publication,
      })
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
