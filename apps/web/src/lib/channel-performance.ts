import type { createDatabase } from '@plataforma/db'
import { z } from 'zod'

export const PerformanceFilters = z.object({ from: z.string().date().optional(), to: z.string().date().optional(),
  account: z.string().uuid().optional(), publication: z.string().uuid().optional() })
export type PerformanceFilters = z.infer<typeof PerformanceFilters>
export interface ChannelPerformanceRow {
  variant_id: string; account_id: string; external_media_id: string; revision: number; thesis: string; content_title: string
  channel: string; format: string; status: string; metrics: Record<string,number> | null; observed_at: Date; reason: string | null
}
export async function readChannelPerformance(pool: ReturnType<typeof createDatabase>['pool'], campaign: string | null,
  filters: PerformanceFilters, limit: number | null, offset = 0) {
  return (await pool.query<ChannelPerformanceRow>(`SELECT DISTINCT ON (s.creative_id)
    s.creative_id AS variant_id,s.account_id,s.external_media_id,s.revision,s.status,s.metrics,s.observed_at,s.reason,
    COALESCE(t.title,'Sem tese') AS thesis,COALESCE(i.hook,c.title,'Sem título') AS content_title,c.channel,c.format
    FROM editorial.channel_metric_snapshots s JOIN editorial.unified_creatives c ON c.id=s.creative_id
    LEFT JOIN editorial.content_items i ON i.id=c.content_item_id LEFT JOIN editorial.theses t ON t.id=COALESCE(i.thesis_id,c.thesis_id)
    WHERE ($1::uuid IS NULL OR COALESCE(i.campaign_id,c.campaign_id)=$1 OR COALESCE(i.campaign_id,c.campaign_id) IS NULL)
      AND ($2::date IS NULL OR s.observed_at >= ($2::date::timestamp AT TIME ZONE 'UTC'))
      AND ($3::date IS NULL OR s.observed_at < (($3::date+1)::timestamp AT TIME ZONE 'UTC'))
      AND ($4::uuid IS NULL OR s.account_id=$4) AND ($5::uuid IS NULL OR s.creative_id=$5)
    ORDER BY s.creative_id,s.observed_at DESC,s.id DESC LIMIT $6 OFFSET $7`,
  [campaign,filters.from ?? null,filters.to ?? null,filters.account ?? null,filters.publication ?? null,limit,offset])).rows
}
