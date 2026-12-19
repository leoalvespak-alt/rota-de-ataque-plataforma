import { createDatabase, editorialTable } from '@plataforma/db'
import { getCampaignContext } from '@/lib/campaign-context'
import { DataGrid, EmptyState, FreshnessLabel, KpiCard, KpiRow } from '@plataforma/ui-bridge'
import { DataPageControls } from '@/components/DataPageControls'
import { appPath } from '@/lib/base-path'
import { DATA_PAGE_SIZE, pageOffset, parseDataPageParams } from '@/lib/data-page'

type SearchParams = Promise<Record<string, string | string[] | undefined>>
export interface ContentPerformanceRow { variantId: string; thesis: string; contentTitle: string; channel: string; format: string; impressions: number; engagements: number; clicks: number; conversions: number; computedAt: string }

export async function ContentPerformance({ searchParams }: { searchParams?: SearchParams } = {}) {
  const { pool } = createDatabase(process.env.DATABASE_URL!)
  const { selected } = await getCampaignContext(pool)
  const params = parseDataPageParams(searchParams ? await searchParams : {})
  const creativesTable = editorialTable('unified_creatives')
  const itemsTable = editorialTable('content_items')
  const thesesTable = editorialTable('theses')
  const values = [selected?.id ?? null, params.from, params.to, DATA_PAGE_SIZE + 1, pageOffset(params.page)]

  const [result, totalResult, freshnessResult, internalFunnel] = await Promise.all([
    pool.query<ContentPerformanceRow>(
      `SELECT variant.id AS "variantId", COALESCE(thesis.title,'Sem tese') AS thesis,
              COALESCE(item.hook, variant.title, 'Sem título') AS "contentTitle",
              variant.channel, variant.format,
              performance.impressions, performance.engagements, performance.clicks,
              performance.conversions, performance.computed_at::text AS "computedAt"
       FROM content_performance performance
       JOIN ${creativesTable} variant ON variant.id = performance.variant_id
       LEFT JOIN ${itemsTable} item ON item.id = variant.content_item_id
       LEFT JOIN ${thesesTable} thesis ON thesis.id = COALESCE(item.thesis_id, variant.thesis_id)
       WHERE ($1::uuid IS NULL OR COALESCE(item.campaign_id, variant.campaign_id) = $1 OR COALESCE(item.campaign_id, variant.campaign_id) IS NULL)
         AND ($2::date IS NULL OR performance.computed_at >= $2::date)
         AND ($3::date IS NULL OR performance.computed_at < ($3::date + interval '1 day'))
       ORDER BY performance.conversions DESC, performance.engagements DESC, performance.computed_at DESC, variant.id
       LIMIT $4 OFFSET $5`,
      values,
    ),
    pool.query<{ total: number }>(
      `SELECT count(*)::int AS total
       FROM content_performance performance
       JOIN ${creativesTable} variant ON variant.id = performance.variant_id
       LEFT JOIN ${itemsTable} item ON item.id = variant.content_item_id
       WHERE ($1::uuid IS NULL OR COALESCE(item.campaign_id, variant.campaign_id) = $1 OR COALESCE(item.campaign_id, variant.campaign_id) IS NULL)
         AND ($2::date IS NULL OR performance.computed_at >= $2::date)
         AND ($3::date IS NULL OR performance.computed_at < ($3::date + interval '1 day'))`,
      values.slice(0, 3),
    ),
    pool.query<{ freshness: string | null }>(
      `SELECT max(performance.computed_at)::text AS freshness
       FROM content_performance performance
       JOIN ${creativesTable} variant ON variant.id = performance.variant_id
       LEFT JOIN ${itemsTable} item ON item.id = variant.content_item_id
       WHERE ($1::uuid IS NULL OR COALESCE(item.campaign_id, variant.campaign_id) = $1 OR COALESCE(item.campaign_id, variant.campaign_id) IS NULL)
         AND ($2::date IS NULL OR performance.computed_at >= $2::date)
         AND ($3::date IS NULL OR performance.computed_at < ($3::date + interval '1 day'))`,
      values.slice(0, 3),
    ),
    pool.query<{ published: number; with_external_id: number; expired: number; blocked: number; uncertain: number }>(
      `SELECT
        count(*) FILTER (WHERE status = 'published')::int AS published,
        count(*) FILTER (WHERE status = 'published' AND (ig_media_id IS NOT NULL OR external_id IS NOT NULL))::int AS with_external_id,
        count(*) FILTER (WHERE editorial_state = 'expired')::int AS expired,
        count(*) FILTER (WHERE blocked_reason IS NOT NULL)::int AS blocked,
        count(*) FILTER (WHERE status = 'uncertain_result' OR editorial_state = 'uncertain_result')::int AS uncertain
       FROM ${creativesTable}
       WHERE ($1::uuid IS NULL OR campaign_id = $1 OR campaign_id IS NULL)`,
      [selected?.id ?? null],
    ),
  ])

  const data = result.rows.slice(0, DATA_PAGE_SIZE)
  const funnel = internalFunnel.rows[0] ?? { published: 0, with_external_id: 0, expired: 0, blocked: 0, uncertain: 0 }
  const columns = [
    { accessorKey: 'variantId', header: 'Variant ID' },
    { accessorKey: 'thesis', header: 'Tese' },
    { accessorKey: 'contentTitle', header: 'Conteúdo' },
    { accessorKey: 'channel', header: 'Canal' },
    { accessorKey: 'format', header: 'Formato' },
    { accessorKey: 'impressions', header: 'Impressões' },
    { accessorKey: 'engagements', header: 'Engajamentos' },
    { accessorKey: 'clicks', header: 'Cliques' },
    { accessorKey: 'conversions', header: 'Conversões' },
    { accessorKey: 'computedAt', header: 'Calculado em' },
  ]
  const exportQuery = new URLSearchParams({ ...(params.from ? { from: params.from } : {}), ...(params.to ? { to: params.to } : {}) }).toString()

  return (
    <section className="bridge-section">
      <header className="module-panel-header">
        <div>
          <p className="module-eyebrow">Performance editorial</p>
          <h2>Operação interna e métricas de canal</h2>
        </div>
        <a className="bridge-button" data-variant="secondary" href={appPath(`/api/performance/content/export${exportQuery ? `?${exportQuery}` : ''}`)}>Exportar CSV</a>
      </header>
      <KpiRow>
        <KpiCard label="Publicados (interno)" value={funnel.published} />
        <KpiCard label="Com ID externo confirmado" value={funnel.with_external_id} />
        <KpiCard label="Bloqueados / vencidos" value={funnel.blocked + funnel.expired} />
        <KpiCard label="Métricas de canal no período" value={Number(totalResult.rows[0]?.total ?? 0)} />
      </KpiRow>
      <FreshnessLabel timestamp={freshnessResult.rows[0]?.freshness ?? null} source="content_performance.computed_at" />
      <DataPageControls page={params.page} hasNext={result.rows.length > DATA_PAGE_SIZE} from={params.from} to={params.to} />
      {data.length
        ? <DataGrid data={data} columns={columns} enableSorting label="Performance por variante" />
        : <EmptyState message={funnel.with_external_id > 0 ? 'Há publicações confirmadas aguardando sincronização de métricas da Meta/Threads.' : 'Nenhuma métrica de canal sincronizada no período. Os KPIs acima refletem o funil interno.'} />}
    </section>
  )
}
