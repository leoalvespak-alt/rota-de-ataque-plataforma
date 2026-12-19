import { createDatabase, editorialTable } from '@plataforma/db'
import { getCampaignContext } from '@/lib/campaign-context'
import { ThesesClient } from './ThesesClient'

export default async function ThesesPage() {
  const { pool } = createDatabase(process.env.DATABASE_URL!)
  try {
    const { selected } = await getCampaignContext(pool)
    const thesesTable = editorialTable('theses')
    const itemsTable = editorialTable('content_items')
    const creativesTable = editorialTable('unified_creatives')
    const theses = (await pool.query(
      `SELECT thesis.id,thesis.title,thesis.description,thesis.tenets,thesis.forbidden_angles,thesis.tone_guidelines,
              thesis.example_hooks,thesis.version,thesis.active,
              count(DISTINCT item.id)::int content_count,
              COALESCE(sum(performance.impressions),0)::int impressions,
              COALESCE(sum(performance.engagements),0)::int engagements,
              COALESCE(sum(performance.conversions),0)::int conversions
       FROM ${thesesTable} thesis
       LEFT JOIN ${itemsTable} item ON item.thesis_id=thesis.id
       LEFT JOIN ${creativesTable} variant ON variant.content_item_id=item.id
       LEFT JOIN content_performance performance ON performance.variant_id=variant.id
       WHERE ($1::uuid IS NULL OR thesis.campaign_id=$1 OR thesis.campaign_id IS NULL)
       GROUP BY thesis.id
       ORDER BY thesis.active DESC,thesis.title`,
      [selected?.id ?? null],
    )).rows
    return <ThesesClient initialTheses={theses} />
  } finally {}
}
