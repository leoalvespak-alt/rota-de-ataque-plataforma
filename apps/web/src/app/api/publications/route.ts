import { createDatabase, editorialTable } from '@plataforma/db'
import { fromLegacyStatus } from '@plataforma/shared'
import { NextResponse } from 'next/server'
import { apiErrorResponse } from '@/lib/api-errors'
import { getCampaignContext } from '@/lib/campaign-context'
import { requireRole } from '@/lib/permissions'

export async function GET(request: Request) {
  try { await requireRole('viewer') } catch (error) { return apiErrorResponse(error) }
  const url = new URL(request.url)
  const search = url.searchParams.get('q')?.trim() || null
  const channel = url.searchParams.get('channel')?.trim() || null
  const format = url.searchParams.get('format')?.trim() || null
  const state = url.searchParams.get('state')?.trim() || null
  const accountId = url.searchParams.get('accountId')?.trim() || null
  const highlightId = url.searchParams.get('item')?.trim() || null
  const page = Math.max(1, Number.parseInt(url.searchParams.get('page') ?? '1', 10) || 1)
  const pageSize = Math.min(100, Math.max(1, Number.parseInt(url.searchParams.get('pageSize') ?? '30', 10) || 30))
  const offset = (page - 1) * pageSize

  const { pool } = createDatabase(process.env.DATABASE_URL!)
  try {
    const { selected } = await getCampaignContext(pool)
    const campaignParam = url.searchParams.get('campaignId')
    const campaignId = campaignParam === 'all' ? null : (campaignParam || selected?.id || null)
    const creativesTable = editorialTable('unified_creatives')
    const thesesTable = editorialTable('theses')
    const transitionsTable = editorialTable('editorial_state_transitions')

    const conditions = ['($1::uuid IS NULL OR uc.campaign_id = $1 OR uc.campaign_id IS NULL)']
    const values: unknown[] = [campaignId]

    if (highlightId && /^[0-9a-f-]{36}$/i.test(highlightId)) {
      values.push(highlightId)
      conditions.push(`uc.id = $${values.length}::uuid`)
    }
    if (channel) {
      values.push(channel)
      conditions.push(`uc.channel = $${values.length}`)
    }
    if (format) {
      values.push(format)
      conditions.push(`uc.format = $${values.length}`)
    }
    if (accountId && /^[0-9a-f-]{36}$/i.test(accountId)) {
      values.push(accountId)
      conditions.push(`uc.account_id = $${values.length}::uuid`)
    }
    if (state) {
      values.push(state)
      conditions.push(`(uc.editorial_state = $${values.length} OR uc.status = $${values.length})`)
    }
    if (search) {
      values.push(`%${search}%`)
      conditions.push(`(COALESCE(uc.title,'') ILIKE $${values.length} OR COALESCE(uc.caption,'') ILIKE $${values.length} OR COALESCE(uc.origin,'') ILIKE $${values.length})`)
    }

    const whereSql = conditions.join(' AND ')
    const [countRes, rowsRes, accountsRes] = await Promise.all([
      pool.query<{ total: number }>(`SELECT count(*)::int AS total FROM ${creativesTable} uc WHERE ${whereSql}`, values),
      pool.query(
        `SELECT uc.id, uc.title, uc.caption, uc.channel, uc.format, uc.status, uc.editorial_state,
                uc.revision, uc.approved_by, uc.approved_revision, uc.approved_at,
                uc.scheduled_for, uc.published_at, uc.timezone, uc.origin, uc.batch_id,
                uc.thesis_id, t.title AS thesis_title, uc.account_id, a.username AS account_username,
                uc.finding_id, uc.content_item_id, uc.design_project_id,
                uc.media_asset_ref, uc.media_manifest, uc.ig_media_id, uc.external_id,
                uc.external_permalink, uc.published_evidence, uc.blocked_reason, uc.state_reason,
                uc.copy_data, uc.created_at, uc.updated_at,
                (SELECT jsonb_agg(jsonb_build_object(
                   'command', tr.command, 'fromState', tr.from_state, 'toState', tr.to_state,
                   'actorId', tr.actor_id, 'revision', tr.revision, 'reason', tr.reason, 'createdAt', tr.created_at
                 ) ORDER BY tr.created_at DESC)
                 FROM (SELECT * FROM ${transitionsTable} WHERE creative_id = uc.id ORDER BY created_at DESC LIMIT 5) tr
                ) AS recent_transitions
         FROM ${creativesTable} uc
         LEFT JOIN ${thesesTable} t ON t.id = uc.thesis_id
         LEFT JOIN public.accounts a ON a.id = uc.account_id
         WHERE ${whereSql}
         ORDER BY
           CASE uc.editorial_state
             WHEN 'uncertain_result' THEN 0
             WHEN 'scheduled' THEN 1
             WHEN 'expired' THEN 2
             WHEN 'ready_for_queue' THEN 3
             WHEN 'awaiting_review' THEN 4
             WHEN 'blocked' THEN 5
             WHEN 'failed' THEN 6
             ELSE 7
           END,
           uc.scheduled_for ASC NULLS LAST,
           uc.updated_at DESC
         LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
        [...values, pageSize, offset],
      ),
      pool.query<{ id: string; username: string; role: string; status: string }>(
        `SELECT id, username, role, status FROM public.accounts ORDER BY username`,
      ),
    ])

    const items = rowsRes.rows.map((row: Record<string, unknown>) => ({
      ...row,
      editorial_state: row.editorial_state ?? fromLegacyStatus(String(row.status ?? 'draft'), row.scheduled_for as string | null),
    }))
    const total = countRes.rows[0]?.total ?? 0

    return NextResponse.json({
      items,
      accounts: accountsRes.rows,
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      meta: { traceId: crypto.randomUUID(), campaignId },
    })
  } catch (error) {
    return apiErrorResponse(error)
  }
}
