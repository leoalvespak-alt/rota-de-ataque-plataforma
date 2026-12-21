import Link from 'next/link'
import { createDatabase } from '@plataforma/db'
import { DataGrid, EmptyState, FreshnessLabel } from '@plataforma/ui-bridge'
import { getCampaignContext } from '@/lib/campaign-context'
import { PerformanceFilters, readChannelPerformance } from '@/lib/channel-performance'
import { appPath } from '@/lib/base-path'

type SearchParams = Promise<Record<string, string | string[] | undefined>>
export async function ContentPerformance({ searchParams }: { searchParams?: SearchParams } = {}) {
  const raw = searchParams ? await searchParams : {}
  const parsed = PerformanceFilters.safeParse(Object.fromEntries(['from','to','account','publication']
    .filter(k => typeof raw[k] === 'string' && raw[k] !== '').map(k => [k,raw[k]])))
  const filters = parsed.success ? parsed.data : {}
  const page = Math.max(1,Math.min(10000,Number(raw.page) || 1))
  const query = new URLSearchParams(filters as Record<string,string>)
  const { pool } = createDatabase(process.env.DATABASE_URL!)
  const { selected } = await getCampaignContext(pool)
  const [rows, accounts] = await Promise.all([
    readChannelPerformance(pool,selected?.id ?? null,filters,31,(page-1)*30),
    pool.query<{ id: string; username: string }>('SELECT id,username FROM public.accounts WHERE role=\'actor\' ORDER BY username'),
  ])
  const data = rows.slice(0,30).map(r => ({
    publication: r.variant_id, account: r.account_id, revision: r.revision, thesis: r.thesis, title: r.content_title,
    channel: r.channel, status: r.status, reach: r.metrics?.reach ?? 'Indisponível',
    saved: r.metrics?.saved ?? 'Indisponível', shares: r.metrics?.shares ?? 'Indisponível',
    interactions: r.metrics?.total_interactions ?? 'Indisponível', observed: new Date(r.observed_at).toISOString(),
  }))
  const columns = Object.keys(data[0] ?? {}).map(key => ({ accessorKey: key, header: ({
    publication: 'Publicação', account: 'Conta', revision: 'Revisão', thesis: 'Tese', title: 'Conteúdo', channel: 'Canal',
    status: 'Estado', reach: 'Alcance', saved: 'Salvos', shares: 'Compartilhamentos', interactions: 'Interações', observed: 'Coletado em UTC',
  } as Record<string,string>)[key] ?? key }))
  const pageLink = (p: number) => { const next = new URLSearchParams(query); next.set('page',String(p)); return `/desempenho?${next}` }
  return <section className="bridge-section">
    <header><h2>Métricas de canal</h2>
      <a className="bridge-button" href={appPath(`/api/performance/content/export?${query}`)}>Exportar CSV</a>
    </header>
    <form method="get" action={appPath('/desempenho')} className="action-row">
      <label>De (UTC)<input name="from" type="date" defaultValue={filters.from} /></label>
      <label>Até (UTC)<input name="to" type="date" defaultValue={filters.to} /></label>
      <label>Conta<select name="account" defaultValue={filters.account ?? ''}><option value="">Todas</option>
        {accounts.rows.map(a => <option key={a.id} value={a.id}>{a.username}</option>)}</select></label>
      <label>Publicação<input name="publication" placeholder="ID da publicação" defaultValue={filters.publication} /></label>
      <button type="submit">Filtrar</button>
    </form>
    {!parsed.success && <p role="alert">Filtros inválidos.</p>}
    <FreshnessLabel timestamp={rows[0]?.observed_at ? new Date(rows[0].observed_at).toISOString() : null} source="channel_metric_snapshots" />
    {data.length ? <DataGrid data={data} columns={columns} enableSorting label="Métricas por publicação" />
      : <EmptyState message="Nenhuma coleta disponível para este período." />}
    <nav>{page > 1 && <Link href={pageLink(page-1)}>Anterior</Link>} {' '}
      {rows.length > 30 && <Link href={pageLink(page+1)}>Próxima</Link>}</nav>
  </section>
}
