import { createDatabase, editorialTable } from '@plataforma/db'
import { NextResponse } from 'next/server'
import { apiErrorResponse } from '@/lib/api-errors'
import { getCampaignContext } from '@/lib/campaign-context'
import { requireRole } from '@/lib/permissions'

type FunnelRow = {
  stage: string
  id: string
  title: string
  status: string
  editorial_state: string | null
  entered_at: string
  age_hours: number
  locked: boolean
  source_id: string | null
  source_kind: string | null
  next_id: string | null
  provenance: 'linked' | 'pending' | 'manual' | 'orphan'
  queue_reason: string | null
  queue_position: number | null
  blocked_reason: string | null
}

export async function GET() {
  const traceId = crypto.randomUUID()
  try { await requireRole('viewer') } catch (error) { return apiErrorResponse(error) }
  const { pool } = createDatabase(process.env.DATABASE_URL!)
  try {
    const { selected } = await getCampaignContext(pool)
    const itemsTable = editorialTable('content_items')
    const creativesTable = editorialTable('unified_creatives')

    const result = await pool.query<FunnelRow>(
      `WITH funnel AS (
        SELECT
          'suggestions'::text AS stage,
          suggestion.id,
          COALESCE(suggestion.title, 'Sugestão') AS title,
          suggestion.curation_status AS status,
          NULL::text AS editorial_state,
          suggestion.created_at AS entered_at,
          false AS locked,
          suggestion.source_id,
          'suggestion'::text AS source_kind,
          (SELECT opportunity.id FROM content_opportunities opportunity WHERE opportunity.source_suggestion_id = suggestion.id LIMIT 1) AS next_id,
          NULL::text AS queue_reason,
          NULL::int AS queue_position,
          NULL::text AS blocked_reason
        FROM content_suggestions suggestion
        WHERE ($1::uuid IS NULL OR suggestion.campaign_id = $1 OR suggestion.campaign_id IS NULL)

        UNION ALL

        SELECT
          'opportunities'::text,
          opportunity.id,
          COALESCE(opportunity.hook, opportunity.thesis, 'Oportunidade'),
          opportunity.status,
          NULL::text,
          opportunity.created_at,
          false,
          opportunity.source_suggestion_id,
          CASE WHEN opportunity.source_suggestion_id IS NOT NULL THEN 'suggestion' ELSE 'radar' END,
          (SELECT item.id FROM ${itemsTable} item WHERE item.opportunity_id = opportunity.id ORDER BY item.created_at LIMIT 1),
          NULL::text,
          NULL::int,
          NULL::text
        FROM content_opportunities opportunity
        WHERE opportunity.status <> 'archived'
          AND ($1::uuid IS NULL OR opportunity.campaign_id = $1 OR opportunity.campaign_id IS NULL)

        UNION ALL

        SELECT
          'items'::text,
          item.id,
          COALESCE(item.hook, item.angle, 'Conteúdo'),
          item.status,
          NULL::text,
          item.created_at,
          (item.locked_at IS NOT NULL),
          item.opportunity_id,
          CASE WHEN item.opportunity_id IS NOT NULL THEN 'opportunity' ELSE 'manual' END,
          (SELECT variant.id FROM ${creativesTable} variant WHERE variant.content_item_id = item.id ORDER BY variant.created_at LIMIT 1),
          NULL::text,
          NULL::int,
          NULL::text
        FROM ${itemsTable} item
        WHERE ($1::uuid IS NULL OR item.campaign_id = $1 OR item.campaign_id IS NULL)

        UNION ALL

        SELECT
          'variants'::text,
          variant.id,
          COALESCE(variant.payload->>'caption', variant.title, item.hook, variant.format, 'Variante'),
          COALESCE(variant.variant_status, variant.status),
          variant.editorial_state,
          variant.created_at,
          (variant.variant_locked_at IS NOT NULL OR variant.locked_at IS NOT NULL),
          variant.content_item_id,
          'content_item'::text,
          (
            SELECT pub.id
            FROM ${creativesTable} pub
            WHERE pub.publication_variant_id = variant.id
               OR (pub.id = variant.id AND pub.status IN ('ready', 'scheduled', 'published', 'dispatching', 'uncertain_result'))
            ORDER BY pub.scheduled_for NULLS LAST, pub.published_at NULLS LAST
            LIMIT 1
          ),
          variant.copy_data->>'queueReason',
          NULL::int,
          variant.blocked_reason
        FROM ${creativesTable} variant
        JOIN ${itemsTable} item ON item.id = variant.content_item_id
        WHERE ($1::uuid IS NULL OR item.campaign_id = $1 OR item.campaign_id IS NULL)

        UNION ALL

        SELECT
          'publications'::text,
          pub.id,
          COALESCE(pub.title, pub.caption, 'Publicação'),
          pub.status,
          pub.editorial_state,
          COALESCE(pub.scheduled_for, pub.published_at, pub.created_at),
          (pub.locked_at IS NOT NULL),
          COALESCE(
            pub.finding_id,
            CASE
              WHEN (pub.copy_data->>'findingId') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                THEN (pub.copy_data->>'findingId')::uuid
              ELSE NULL
            END,
            pub.content_item_id,
            pub.source_suggestion_id,
            pub.thesis_id
          ),
          CASE
            WHEN pub.finding_id IS NOT NULL OR pub.copy_data->>'source' = 'radar' THEN 'radar'
            WHEN pub.content_item_id IS NOT NULL THEN 'content_item'
            WHEN pub.source_suggestion_id IS NOT NULL THEN 'suggestion'
            WHEN pub.thesis_id IS NOT NULL THEN 'thesis'
            ELSE 'manual'
          END,
          NULL::uuid,
          pub.copy_data->>'queueReason',
          CASE
            WHEN pub.status IN ('scheduled', 'ready', 'ready_for_queue')
              THEN row_number() OVER (
                PARTITION BY (pub.status IN ('scheduled', 'ready', 'ready_for_queue'))
                ORDER BY pub.scheduled_for ASC NULLS LAST, pub.created_at ASC
              )::int
            ELSE NULL::int
          END,
          pub.blocked_reason
        FROM ${creativesTable} pub
        WHERE ($1::uuid IS NULL OR pub.campaign_id = $1 OR pub.campaign_id IS NULL)
      ), enriched AS (
        SELECT
          funnel.*,
          CASE
            WHEN stage = 'publications' AND source_id IS NULL THEN 'manual'
            WHEN (stage = 'suggestions' AND next_id IS NOT NULL)
              OR (stage = 'opportunities' AND (source_id IS NOT NULL OR next_id IS NOT NULL))
              OR (stage = 'items' AND (source_id IS NOT NULL OR next_id IS NOT NULL))
              OR (stage = 'variants' AND (source_id IS NOT NULL OR next_id IS NOT NULL))
              OR (stage = 'publications' AND source_id IS NOT NULL)
              THEN 'linked'
            WHEN status IN ('approved', 'scheduled', 'published', 'producing', 'expired')
              THEN 'orphan'
            ELSE 'pending'
          END AS provenance
        FROM funnel
      )
      SELECT
        stage, id, title, status, editorial_state, entered_at::text,
        round(extract(epoch FROM (now() - entered_at)) / 3600)::int AS age_hours,
        locked, source_id, source_kind, next_id, provenance,
        queue_reason, queue_position, blocked_reason
      FROM enriched
      ORDER BY entered_at DESC`,
      [selected?.id ?? null],
    )

    const stages = ['suggestions', 'opportunities', 'items', 'variants', 'publications'].map((stage) => {
      const items = result.rows.filter((item) => item.stage === stage)
      const averageDwellHours = items.length ? Math.round(items.reduce((sum, item) => sum + Number(item.age_hours), 0) / items.length) : 0
      return {
        stage,
        count: items.length,
        averageDwellHours,
        stuck: items.filter((item) => item.locked || item.provenance === 'orphan' || Boolean(item.blocked_reason) || item.editorial_state === 'expired' || Number(item.age_hours) >= 168).length,
        items: items.slice(0, 100),
      }
    })

    return NextResponse.json({
      generatedAt: new Date().toISOString(),
      stages,
      meta: { traceId, sourceStatus: 'ready', campaignId: selected?.id ?? null },
    })
  } catch (error) {
    return apiErrorResponse(error)
  }
}
