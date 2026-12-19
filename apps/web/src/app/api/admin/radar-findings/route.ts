import { createDatabase } from '@plataforma/db'
import { NextResponse } from 'next/server'
import { apiErrorResponse } from '@/lib/api-errors'
import { getCampaignContext } from '@/lib/campaign-context'
import { requireRole } from '@/lib/permissions'

export async function GET(request: Request) {
  try { await requireRole('viewer') } catch (error) { return apiErrorResponse(error) }
  const url = new URL(request.url)
  const search = url.searchParams.get('q')?.trim() || null
  const uf = url.searchParams.get('uf')?.trim().toUpperCase() || null
  const phase = url.searchParams.get('phase')?.trim() || null
  const source = url.searchParams.get('source')?.trim() || null
  const status = url.searchParams.get('status')?.trim() || 'pending'
  const age = url.searchParams.get('age')?.trim() || 'all'
  const page = Math.max(1, Number.parseInt(url.searchParams.get('page') ?? '1', 10) || 1)
  const pageSize = Math.min(100, Math.max(1, Number.parseInt(url.searchParams.get('pageSize') ?? '25', 10) || 25))
  const offset = (page - 1) * pageSize

  const { pool } = createDatabase(process.env.DATABASE_URL!)
  try {
    const { selected } = await getCampaignContext(pool)
    const campaignParam = url.searchParams.get('campaignId')
    const campaignId = campaignParam === 'all' ? null : (campaignParam || selected?.id || null)

    const conditions = [
      '($1::uuid IS NULL OR campaign_id = $1 OR campaign_id IS NULL)',
    ]
    const values: unknown[] = [campaignId]

    if (status === 'pending') {
      conditions.push(`action_status IN ('pending', 'snoozed') AND (snooze_until IS NULL OR snooze_until <= now())`)
    } else if (status === 'snoozed') {
      conditions.push(`action_status = 'snoozed'`)
    } else if (status !== 'all') {
      values.push(status)
      conditions.push(`action_status = $${values.length}`)
    }

    if (search) {
      values.push(`%${search}%`)
      conditions.push(`(title ILIKE $${values.length} OR COALESCE(summary,'') ILIKE $${values.length} OR COALESCE(concurso_alvo,'') ILIKE $${values.length} OR COALESCE(banca,'') ILIKE $${values.length})`)
    }
    if (uf) {
      values.push(uf)
      conditions.push(`estado = $${values.length}`)
    }
    if (phase) {
      values.push(phase)
      conditions.push(`fase_ciclo = $${values.length}`)
    }
    if (source) {
      values.push(source)
      conditions.push(`source_name = $${values.length}`)
    }
    if (age === 'recent') {
      conditions.push(`created_at >= now() - interval '7 days'`)
    } else if (age === 'stale') {
      conditions.push(`created_at < now() - interval '7 days'`)
    }

    const whereClause = conditions.join(' AND ')
    const countRes = await pool.query<{ total: number }>(
      `SELECT count(*)::int AS total FROM radar_findings WHERE ${whereClause}`,
      values,
    )
    const total = countRes.rows[0]?.total ?? 0

    const listValues = [...values, pageSize, offset]
    const rowsRes = await pool.query(
      `SELECT id, title, summary, source_url, source_name, concurso_alvo, estado, banca, fase_ciclo,
              categoria, relevance_score, confidence, factuality_score, review_status,
              action_status, snooze_until, snooze_reason, dismiss_reason, last_revalidated_at,
              promoted_creative_id, campaign_id, created_at, updated_at
       FROM radar_findings
       WHERE ${whereClause}
       ORDER BY created_at DESC, relevance_score DESC, id DESC
       LIMIT $${listValues.length - 1} OFFSET $${listValues.length}`,
      listValues,
    )

    return NextResponse.json({
      items: rowsRes.rows,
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
