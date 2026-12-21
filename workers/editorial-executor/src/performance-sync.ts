import type { Pool } from 'pg'
import type { TaskHandler } from '@plataforma/task-runtime'
import { instagramGraphConfig } from './instagram-graph.js'

type MetricRow = { id: string; account_id: string; external_id: string; revision: number; channel: string;
  meta_ig_user_id: string | null; published_at: Date | null }

export function createPerformanceSyncTaskHandler(pool: Pool, requester: typeof fetch = fetch): TaskHandler {
  return async (_request, context) => {
    const graph = instagramGraphConfig()
    let cursor = typeof context.checkpoint?.cursor === 'string' ? context.checkpoint.cursor : ''
    let processed = 0
    for (;;) {
      const rows = (await pool.query<MetricRow>(`SELECT c.id,c.account_id,c.external_id,c.revision,c.channel,c.published_at,a.meta_ig_user_id
        FROM editorial.unified_creatives c JOIN public.accounts a ON a.id=c.account_id
        WHERE c.editorial_state='published' AND c.external_id IS NOT NULL AND c.id::text>$1
        ORDER BY c.id::text LIMIT 100`, [cursor])).rows
      if (!rows.length) break
      for (const row of rows) {
        if (context.signal.aborted) throw new Error('performance_sync_aborted')
        let status: 'ready' | 'permission_missing' | 'unavailable' = 'permission_missing'
        let metrics: Record<string, number> | null = null, reason: string | null = 'account_or_permission_unverified'
        if (row.channel === 'instagram' && graph && row.meta_ig_user_id === graph.accountId) {
          try {
            const url = new URL(`${graph.baseUrl}/${graph.version}/${encodeURIComponent(row.external_id)}/insights`)
            url.searchParams.set('metric','reach,saved,shares,total_interactions')
            const response = await requester(url, {
              headers: { authorization: `Bearer ${graph.token}` },
              signal: AbortSignal.timeout(15000),
              redirect: 'error',
            })
            const data = await response.json() as { data?: Array<{ name?: string; values?: Array<{ value?: unknown }>; total_value?: { value?: unknown } }>;
              error?: { code?: number } }
            if (!response.ok) {
              status = [10, 190, 200].includes(data.error?.code ?? 0) || response.status === 403 ? 'permission_missing' : 'unavailable'
              reason = `provider_http_${response.status}`
            } else {
              const values: Record<string, number> = {}
              for (const item of data.data ?? []) {
                const value = item.total_value?.value ?? item.values?.at(-1)?.value
                if (item.name && typeof value === 'number' && Number.isFinite(value)) values[item.name] = value
              }
              if (Object.keys(values).length) { status = 'ready'; metrics = values; reason = null }
              else { status = 'unavailable'; reason = 'no_metrics_returned' }
            }
          } catch { status = 'unavailable'; reason = 'provider_request_failed' }
        }
        await pool.query(`INSERT INTO editorial.channel_metric_snapshots
          (creative_id,account_id,external_media_id,revision,window_start,status,metrics,reason,run_id)
          VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9) ON CONFLICT(creative_id,run_id) DO NOTHING`,
        [row.id,row.account_id,row.external_id,row.revision,row.published_at,status,metrics ? JSON.stringify(metrics) : null,reason,context.runId])
        cursor = row.id; processed++
        await context.saveCheckpoint({ cursor })
      }
      if (rows.length < 100) break
    }
    return { result: { processed } }
  }
}
