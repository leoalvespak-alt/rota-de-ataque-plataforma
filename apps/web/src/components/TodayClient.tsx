'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { EmptyState, ErrorState, FreshnessLabel, KpiSkeleton, ModuleHeader, MetricStrip, SectionHeader, StatusBadge, WorkspaceGrid } from '@plataforma/ui-bridge'
import { appPath } from '@/lib/base-path'

export type TodayData = {
  generatedAt: string
  campaign: { id: string; name: string } | null
  decisions: { review: number; radar: number; radarStale?: number; insights: number; suggestions: number; engagement: number }
  slots: Array<{ id: string; title: string; channel: string; scheduled_for: string }>
  overdueSlots?: Array<{ id: string; title: string; channel: string; scheduled_for: string }>
  creativeHealth?: { blocked: number; uncertain: number; awaiting_review: number; ready: number }
  radarSchedule?: { last_run_at: string | null; next_run_at: string | null; enabled: boolean } | null
  healthLabel?: string
  runtime?: { lastSuccess: string | null; pendingOutbox: number; oldestOutbox: string | null }
  engines: Array<{ key: string; name: string; state: 'attention' | 'error'; errors: number; divergent: number; reasonCode?: string | null; title?: string | null; impact?: string | null; nextAction?: string | null; traceId?: string | null }>
  failedQueues: Array<{ name: string; failed: number }>
  expiringTokens: Array<{ id: string; username: string; role: string; expires_at: string }>
  actions: Array<{ label: string; href: string }>
  meta?: { traceId?: string }
}

export function TodayClient({ initialData }: { initialData?: TodayData }) {
  const [data, setData] = useState<TodayData | null>(initialData ?? null)
  const [error, setError] = useState('')
  const [traceId, setTraceId] = useState('trace_indisponivel')

  useEffect(() => {
    if (initialData) return
    const controller = new AbortController()
    fetch(appPath('/api/dashboard/today'), { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        const body = await response.json() as TodayData & { error?: string; message?: string; traceId?: string }
        setTraceId(body.meta?.traceId ?? body.traceId ?? 'trace_indisponivel')
        if (!response.ok) throw new Error(body.message ?? body.error ?? 'Não foi possível carregar o Pulso.')
        setData(body)
      })
      .catch((reason) => { if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : 'Falha inesperada.') })
    return () => controller.abort()
  }, [initialData])

  const reload = () => { setError(''); setData(null); window.location.reload() }
  if (error) return <main className="bridge-page-content"><ModuleHeader eyebrow="Centro de comando" title="Pulso" subtitle="A operação não pôde ser lida neste momento." /><ErrorState traceId={traceId} runbook="/sistema/avancado/runbooks" message={error} onRetry={reload} /></main>
  if (!data) return <main className="bridge-page-content" aria-busy="true"><ModuleHeader eyebrow="Centro de comando" title="Pulso" subtitle="Carregando o trabalho editorial que precisa de atenção." /><KpiSkeleton count={4} /></main>

  const totalDecisions = data.decisions.review + data.decisions.radar + data.decisions.suggestions + data.decisions.engagement
  const overdueCount = data.overdueSlots?.length ?? 0
  const lastRadar = data.radarSchedule?.last_run_at
    ? `coleta ${new Date(data.radarSchedule.last_run_at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}`
    : 'sem coleta registrada'
  return <main className="bridge-page-content">
    <ModuleHeader eyebrow="Centro de comando" title="Pulso" subtitle={data.campaign ? `Acompanhe a próxima ação de ${data.campaign.name}.` : 'Centro de comando editorial.'} context={`Atualizado ${new Date(data.generatedAt).toLocaleTimeString('pt-BR')} · ${lastRadar}`} actions={<button className="bridge-button" type="button" onClick={reload}>Atualizar</button>} />
    <MetricStrip metrics={[
      { label: 'Decisões pendentes', value: totalDecisions, period: data.decisions.radarStale ? `${data.decisions.radarStale} > 7 dias` : 'agora · fonte editorial', sourceStatus: 'ready', href: '/review-inbox' },
      { label: 'Slots próximas 24h', value: data.slots.length, period: overdueCount > 0 ? `${overdueCount} vencido(s)` : 'fila em dia', sourceStatus: 'ready', href: '/planejamento/calendario' },
      { label: 'Bloqueios / incertos', value: (data.creativeHealth?.blocked ?? 0) + (data.creativeHealth?.uncertain ?? 0), period: `${data.creativeHealth?.ready ?? 0} pronto(s) para fila`, sourceStatus: 'ready', href: '/planejamento/calendario' },
      { label: 'Saúde da operação', value: data.healthLabel ?? 'Indisponível', period: data.failedQueues.length ? `${data.failedQueues.length} falha(s) 24h` : `${data.engines.length} alerta(s) de processo`, sourceStatus: 'ready', href: '/sistema/saude' },
    ]} />
    {data.runtime && <p>Outbox pendente: {data.runtime.pendingOutbox} · Mais antiga: {data.runtime.oldestOutbox ? new Date(data.runtime.oldestOutbox).toLocaleString('pt-BR') : 'sem pendências'} · Último sucesso: {data.runtime.lastSuccess ? new Date(data.runtime.lastSuccess).toLocaleString('pt-BR') : 'sem registro'}</p>}
    {data.engines.length > 0 && <section><SectionHeader eyebrow="Operação" title="Processos que exigem atenção" /><ul>{data.engines.map(engine => <li key={engine.key}>{engine.name} · {engine.nextAction ?? engine.reasonCode} · <Link href="/sistema/saude">Ver saúde</Link></li>)}</ul></section>}
    <WorkspaceGrid main={<><header className="module-panel-header"><div><p className="module-eyebrow">Fluxo de trabalho</p><h2>O que precisa de decisão</h2></div><Link href="/review-inbox">Ver fila completa →</Link></header><div className="module-list">{[['Revisão humana', data.decisions.review, '/decisoes/revisao'], ['Radar', data.decisions.radar, '/review-inbox?aba=radar'], ['Sugestões editoriais', data.decisions.suggestions, '/planejamento/oportunidades'], ['Inbox social', data.decisions.engagement, '/inbox'], ['Agendas vencidas', overdueCount, '/planejamento/calendario']].map(([label, count, href]) => <Link href={String(href)} key={String(label)}><StatusBadge status={Number(count) > 0 ? 'DECIDIR' : 'LIMPO'} /><strong>{label}</strong><span>{count} item(ns) aguardando ação</span></Link>)}</div></>} rail={<><section><SectionHeader eyebrow="Agora" title="Próximas 24 horas" />{data.slots.length ? <div className="module-list">{data.slots.map((slot) => <article key={slot.id}><strong>{slot.title}</strong><span>{slot.channel} · {new Date(slot.scheduled_for).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</span></article>)}</div> : <EmptyState message="Nenhum slot editorial previsto nas próximas 24 horas." />}{overdueCount > 0 && <div style={{ marginTop: 12 }}><small style={{ color: 'var(--status-error)' }}>{overdueCount} publicação(ões) com horário passado exigem reagendamento ou triagem.</small></div>}</section><section><SectionHeader eyebrow="Atalhos" title="Próximas ações" /><ol>{data.actions.map((action) => <li key={action.href}><Link href={action.href}>{action.label}</Link></li>)}</ol></section><section><FreshnessLabel timestamp={data.generatedAt} source="dashboard/today" /></section></>} />
  </main>
}
