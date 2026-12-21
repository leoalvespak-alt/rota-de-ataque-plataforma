import { createDatabase } from '@plataforma/db'
import { NextResponse } from 'next/server'
import { apiErrorResponse } from '@/lib/api-errors'
import { getCampaignContext } from '@/lib/campaign-context'
import { requireRole } from '@/lib/permissions'
import { PerformanceFilters, readChannelPerformance } from '@/lib/channel-performance'

function csv(value: unknown): string {
  let text = value == null ? '' : String(value)
  if (/^[=+\-@\t\r]/u.test(text)) text = "'" + text
  return `"${text.replace(/"/gu,'""')}"`
}
export async function GET(request: Request) {
  try {
    await requireRole('viewer')
    const parsed = PerformanceFilters.safeParse(Object.fromEntries(new URL(request.url).searchParams))
    if (!parsed.success) return NextResponse.json({ error: 'invalid_filters' }, { status: 400 })
    const { pool } = createDatabase(process.env.DATABASE_URL!)
    const { selected } = await getCampaignContext(pool)
    const rows = await readChannelPerformance(pool,selected?.id ?? null,parsed.data,null)
    const fields = ['variant_id','account_id','external_media_id','revision','thesis','content_title','channel','format',
      'status','reach','saved','shares','total_interactions','observed_at','reason']
    const lines = rows.map(r => {
      const data: Record<string,unknown> = { ...r, ...r.metrics, observed_at: new Date(r.observed_at).toISOString() }
      return fields.map(f => csv(data[f])).join(',')
    })
    return new Response([fields.join(','),...lines].join('\n')+'\n', { headers: {
      'content-type': 'text/csv; charset=utf-8', 'content-disposition': 'attachment; filename="content-performance.csv"' } })
  } catch (error) { return apiErrorResponse(error) }
}
