import { randomUUID } from 'node:crypto'
import { NextResponse } from 'next/server'
import { createDatabase, editorialTable } from '@plataforma/db'
import { creativeBridgePayloadSchema } from '@plataforma/organic-intelligence'
import { requireRole } from '@/lib/permissions'

function resolveRecommendedTemplate(format: string | null | undefined): string {
  const f = (format ?? 'carousel').toLowerCase()
  if (f.includes('stor')) return 'st-headline'
  if (f.includes('static') || f.includes('feed') || f.includes('post') || f.includes('estatico')) return 'fd-headline'
  return 'cr-cover'
}

function resolveAspectRatio(format: string | null | undefined): string {
  const f = (format ?? '').toLowerCase()
  return f.includes('stor') ? '9:16' : '4:5'
}

function resolveFormatContract(channel: string, format: string | null | undefined): string {
  const ch = channel.toLowerCase()
  const f = (format ?? 'carousel').toLowerCase()
  if (ch === 'threads') return 'threads_text'
  if (f.includes('stor')) return 'instagram_story'
  if (f.includes('static') || f.includes('feed') || f.includes('post') || f.includes('estatico')) return 'instagram_feed'
  return 'instagram_carousel'
}

async function loadPayload(id: string, pool: ReturnType<typeof createDatabase>['pool']) {
  const creativesTable = editorialTable('unified_creatives')
  const itemsTable = editorialTable('content_items')
  const result = await pool.query<{
    content_item_id: string
    variant_id: string
    opportunity_id: string
    campaign_id: string | null
    thesis: string
    angle: string | null
    hook: string
    channel: string
    format: string | null
    revision: number
    design_project_id: string | null
    account_id: string | null
    cta: string | null
    payload: { caption?: string; slides?: Array<Record<string, unknown>>; cta?: string }
    source_references: Array<{ label?: string; url?: string }>
  }>(
    `SELECT item.id AS content_item_id,
            variant.id AS variant_id,
            opportunity.id AS opportunity_id,
            item.campaign_id,
            opportunity.thesis,
            opportunity.angle,
            item.hook,
            variant.channel,
            variant.format,
            COALESCE(variant.revision, 1) AS revision,
            variant.design_project_id,
            variant.account_id,
            variant.cta,
            variant.payload,
            opportunity.source_references
     FROM content_opportunities opportunity
     JOIN ${itemsTable} item ON item.opportunity_id = opportunity.id
     JOIN ${creativesTable} variant ON variant.content_item_id = item.id AND variant.channel = 'instagram'
     WHERE opportunity.id = $1
       AND opportunity.status IN ('approved', 'producing')
     ORDER BY item.content_version DESC, variant.updated_at DESC
     LIMIT 1`,
    [id],
  )
  const row = result.rows[0]
  if (!row) return null
  const references = (row.source_references ?? []).flatMap((reference) => {
    if (!reference.url || !/^https:\/\//.test(reference.url)) return []
    try {
      return [{ label: reference.label ?? new URL(reference.url).hostname, url: reference.url }]
    } catch {
      return []
    }
  })
  const formatContract = resolveFormatContract(row.channel, row.format)
  const resolvedCta = row.cta ?? row.payload.cta ?? null

  return creativeBridgePayloadSchema.parse({
    schema_version: '2.0',
    content_item_id: row.content_item_id,
    variant_id: row.variant_id,
    opportunity_id: row.opportunity_id,
    campaign_id: row.campaign_id,
    thesis: row.thesis,
    topic: row.thesis,
    hook: row.hook,
    copy: row.payload.caption ?? row.angle ?? row.hook,
    cta: resolvedCta,
    format: formatContract,
    slide_structure: Array.isArray(row.payload.slides) ? row.payload.slides : [],
    media_requirements: {
      aspectRatio: resolveAspectRatio(row.format),
      width: 1080,
      height: resolveAspectRatio(row.format) === '9:16' ? 1920 : 1350,
      reviewRequired: true,
    },
    template_recommendation: resolveRecommendedTemplate(row.format),
    source_references: references,
    correlation_id: randomUUID(),
    revision: Number(row.revision ?? 1),
    design_project_id: row.design_project_id,
    account_id: row.account_id,
  })
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireRole('operator')
  const { pool } = createDatabase(process.env.DATABASE_URL!)
  const payload = await loadPayload((await params).id, pool)
  return payload
    ? NextResponse.json({ type: 'creative-bridge', payload })
    : NextResponse.json({ error: 'approved_draft_not_found' }, { status: 409 })
}

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole('operator')
  const { pool } = createDatabase(process.env.DATABASE_URL!)
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const payload = await loadPayload((await params).id, pool)
    if (!payload) {
      await client.query('ROLLBACK')
      return NextResponse.json({ error: 'approved_draft_not_found' }, { status: 409 })
    }

    // Resume existing open delivery idempotently instead of creating duplicates on page refresh
    const existing = (await client.query(
      `SELECT * FROM creative_bridge_deliveries
       WHERE content_item_id = $1 AND variant_id = $2 AND status IN ('created', 'accepted')
       ORDER BY created_at DESC LIMIT 1`,
      [payload.content_item_id, payload.variant_id],
    )).rows[0]

    if (existing) {
      await client.query('COMMIT')
      return NextResponse.json({ type: 'creative-bridge', payload: existing.payload ?? payload, delivery: existing, resumed: true }, { status: 200 })
    }

    const delivery = (await client.query(
      `INSERT INTO creative_bridge_deliveries(content_item_id, variant_id, schema_version, correlation_id, payload, status)
       VALUES($1, $2, $3, $4, $5::jsonb, 'created')
       RETURNING *`,
      [payload.content_item_id, payload.variant_id, payload.schema_version, payload.correlation_id, JSON.stringify(payload)],
    )).rows[0]

    await client.query(
      `INSERT INTO audit_log(actor_id, action, target, after)
       VALUES($1, 'creative_bridge.created', $2, $3::jsonb)`,
      [user.email ?? 'unknown', payload.content_item_id, JSON.stringify({ correlationId: payload.correlation_id, variantId: payload.variant_id, schemaVersion: payload.schema_version, revision: payload.revision })],
    )
    await client.query('COMMIT')
    return NextResponse.json({ type: 'creative-bridge', payload, delivery, resumed: false }, { status: 201 })
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined)
    throw error
  } finally {
    client.release()
  }
}
