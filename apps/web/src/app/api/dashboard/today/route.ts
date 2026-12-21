import { createDatabase, editorialTable } from '@plataforma/db'
import { NextResponse } from 'next/server'
import { apiErrorResponse } from '@/lib/api-errors'
import { getCampaignContext } from '@/lib/campaign-context'
import { requireRole } from '@/lib/permissions'

export async function GET() {
  const traceId = crypto.randomUUID()
  try { await requireRole('viewer') } catch (error) { return apiErrorResponse(error) }
  const { pool } = createDatabase(process.env.DATABASE_URL!)
  try {
    const { selected } = await getCampaignContext(pool)
    const campaignId = selected?.id ?? null
    const creativesTable = editorialTable('unified_creatives')
    const runsTable = editorialTable('task_runs')
    const schedulesTable = editorialTable('task_schedules')

    const [decisions, slots, overdueSlots, radarMeta, creativeHealth, runtimeMeta, operations, tokens] = await Promise.all([
      pool.query<{ review: number; radar: number; radar_stale: number; insights: number; suggestions: number }>(
        `SELECT
          (SELECT count(*)::int FROM review_inbox r
           WHERE (r.status='pending' OR (r.status='snoozed' AND NULLIF(r.context->>'snooze_until','')::timestamptz<=now()))
             AND ($1::uuid IS NULL OR r.context->>'campaignId'=$1::text OR r.context->>'campaignId' IS NULL)) AS review,
          (SELECT count(*)::int FROM radar_findings WHERE
            (action_status IN ('pending','snoozed') AND (snooze_until IS NULL OR snooze_until<=now()))
            AND ($1::uuid IS NULL OR campaign_id=$1 OR campaign_id IS NULL)) AS radar,
          (SELECT count(*)::int FROM radar_findings WHERE
            (action_status IN ('pending','snoozed') AND (snooze_until IS NULL OR snooze_until<=now()))
            AND created_at < now() - interval '7 days' AND ($1::uuid IS NULL OR campaign_id=$1 OR campaign_id IS NULL)) AS radar_stale,
          (SELECT count(*)::int FROM competitor_insights WHERE NOT processed AND ($1::uuid IS NULL OR campaign_id=$1 OR campaign_id IS NULL)) AS insights,
          (SELECT count(*)::int FROM content_opportunities WHERE status IN ('new','pending') AND ($1::uuid IS NULL OR campaign_id=$1 OR campaign_id IS NULL)) AS suggestions`,
        [campaignId],
      ),
      pool.query<{ id: string; title: string; channel: string; scheduled_for: string; status: string }>(
        `SELECT id, COALESCE(title, caption, 'Publicação') AS title, channel, scheduled_for::text, status
         FROM ${creativesTable}
         WHERE status IN ('approved','scheduled','planned','ready')
           AND scheduled_for >= now() AND scheduled_for < now() + interval '24 hours'
           AND ($1::uuid IS NULL OR campaign_id=$1 OR campaign_id IS NULL)
         ORDER BY scheduled_for`,
        [campaignId],
      ),
      pool.query<{ id: string; title: string; channel: string; scheduled_for: string }>(
        `SELECT id, COALESCE(title, caption, 'Publicação') AS title, channel, scheduled_for::text
         FROM ${creativesTable}
         WHERE status IN ('scheduled','ready')
           AND scheduled_for IS NOT NULL AND scheduled_for < now()
           AND ($1::uuid IS NULL OR campaign_id=$1 OR campaign_id IS NULL)
         ORDER BY scheduled_for ASC
         LIMIT 20`,
        [campaignId],
      ),
      pool.query<{ last_run_at: string | null; next_run_at: string | null; enabled: boolean }>(
        `SELECT last_run_at::text, next_run_at::text, enabled
         FROM ${schedulesTable}
         WHERE task_name = 'news-radar.daily'
         LIMIT 1`,
      ),
      pool.query<{ blocked: number; uncertain: number; awaiting_review: number; ready: number }>(
        `SELECT
          count(*) FILTER (WHERE blocked_reason IS NOT NULL)::int AS blocked,
          count(*) FILTER (WHERE status = 'uncertain_result' OR editorial_state = 'uncertain_result')::int AS uncertain,
          count(*) FILTER (WHERE editorial_state = 'awaiting_review')::int AS awaiting_review,
          count(*) FILTER (WHERE editorial_state = 'ready_for_queue' OR status = 'ready')::int AS ready
         FROM ${creativesTable}
         WHERE ($1::uuid IS NULL OR campaign_id=$1 OR campaign_id IS NULL)`,
        [campaignId],
      ),
      pool.query<{ task_name: string; failed_24h: number; pending_outbox: number }>(
        `SELECT
          COALESCE(t.task_name, 'outbox') AS task_name,
          COALESCE(t.failed_24h, 0)::int AS failed_24h,
          (SELECT count(*)::int FROM ${editorialTable('task_outbox')} WHERE status = 'pending') AS pending_outbox
         FROM (
           SELECT task_name, count(*)::int AS failed_24h
           FROM ${runsTable}
           WHERE status = 'failed' AND COALESCE(completed_at, created_at) >= now() - interval '24 hours'
           GROUP BY task_name
         ) t`,
      ),
      pool.query<{ name: string; enabled: boolean; state: string | null; last_beat_at: string | null; last_success: string | null; pending: number; oldest_outbox: string | null }>(
        `WITH expected AS (
           SELECT worker_name AS name, enabled FROM worker_settings
           UNION ALL
           SELECT 'editorial-executor', true WHERE NOT EXISTS (SELECT 1 FROM worker_settings WHERE worker_name='editorial-executor')
             AND EXISTS (SELECT 1 FROM ${editorialTable('task_runtime_meta')} WHERE key='editorial-executor' AND used_at IS NOT NULL)
         ), outbox AS (
           SELECT count(*)::int AS pending,min(created_at)::text AS oldest_outbox FROM ${editorialTable('task_outbox')} WHERE status='pending'
         )
         SELECT e.name,e.enabled,h.state,h.last_beat_at::text,
           (SELECT max(completed_at)::text FROM ${runsTable} WHERE status='completed') AS last_success,
           outbox.pending,outbox.oldest_outbox
         FROM expected e CROSS JOIN outbox
         LEFT JOIN LATERAL (SELECT state,last_beat_at FROM worker_heartbeats WHERE worker=e.name ORDER BY last_beat_at DESC LIMIT 1) h ON true
         ORDER BY e.name`,
      ),
      pool.query<{ id: string; username: string; role: string; expires_at: string }>(
        `SELECT id,username,role,meta_token_expires_at::text AS expires_at FROM accounts
          WHERE role='actor' AND meta_token_expires_at BETWEEN now() AND now()+interval '7 days'
          ORDER BY meta_token_expires_at`,
      ),
    ])

    const counts = decisions.rows[0] ?? { review: 0, radar: 0, radar_stale: 0, insights: 0, suggestions: 0 }
    const creativeStats = creativeHealth.rows[0] ?? { blocked: 0, uncertain: 0, awaiting_review: 0, ready: 0 }
    const radarSchedule = radarMeta.rows[0] ?? null
    const failedQueues = runtimeMeta.rows.filter((r) => r.failed_24h > 0).map((r) => ({ name: r.task_name, failed: r.failed_24h }))
    const engines = operations.rows.filter(row => row.enabled && (!row.last_beat_at ||
      Date.now() - new Date(row.last_beat_at).getTime() > 90_000 || row.state !== 'running'))
      .map(row => ({ key: row.name, name: row.name, state: 'attention' as const, errors: 0, divergent: 0,
        reasonCode: 'consumer_unavailable', nextAction: 'Verificar consumidor e heartbeat em Sistema' }))
    const runtime = operations.rows[0]
    if (runtime?.oldest_outbox && Date.now() - new Date(runtime.oldest_outbox).getTime() > 300_000) {
      engines.push({ key: 'outbox', name: 'Outbox', state: 'attention', errors: 0, divergent: runtime.pending,
        reasonCode: 'outbox_delayed', nextAction: 'Verificar entrega da outbox em Sistema' })
    }
    const engagement = await pool.query<{ count: number }>(`SELECT count(*)::int AS count FROM ${editorialTable('social_inbox_events')}
      WHERE status IN ('pending_triage','needs_human_review')`)
    const degraded = overdueSlots.rows.length > 0 || creativeStats.uncertain > 0 || failedQueues.length > 0 || engines.length > 0 || tokens.rows.length > 0

    const actions = [
      counts.review + counts.radar > 0 ? { label: 'Revisar decisões editoriais', href: '/review-inbox' } : null,
      overdueSlots.rows.length > 0 ? { label: `Triar ${overdueSlots.rows.length} agenda(s) vencida(s)`, href: '/planejamento/calendario?filter=expired' } : null,
      counts.suggestions > 0 ? { label: 'Revisar oportunidades de conteúdo', href: '/planejamento/oportunidades' } : null,
      (engagement.rows[0]?.count ?? 0) > 0 ? { label: 'Triar Inbox social', href: '/inbox' } : null,
      { label: 'Abrir calendário e fila', href: '/planejamento/calendario' },
      { label: 'Acompanhar saúde e executor', href: '/sistema/saude' },
    ].filter(Boolean) as Array<{ label: string; href: string }>

    return NextResponse.json({
      generatedAt: new Date().toISOString(),
      campaign: selected ? { id: selected.id, name: selected.name } : null,
      decisions: {
        review: counts.review,
        radar: counts.radar,
        radarStale: counts.radar_stale,
        insights: counts.insights,
        suggestions: counts.suggestions,
        engagement: engagement.rows[0]?.count ?? 0,
      },
      slots: slots.rows,
      overdueSlots: overdueSlots.rows,
      creativeHealth: creativeStats,
      radarSchedule,
      healthLabel: degraded ? 'Atenção' : 'Estável',
      engines,
      failedQueues,
      expiringTokens: tokens.rows,
      runtime: { lastSuccess: runtime?.last_success ?? null, pendingOutbox: runtime?.pending ?? null, oldestOutbox: runtime?.oldest_outbox ?? null },
      actions,
      meta: { traceId, sourceStatus: 'ready' },
    })
  } catch (error) {
    return apiErrorResponse(error)
  }
}
