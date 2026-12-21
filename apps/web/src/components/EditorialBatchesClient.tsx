'use client'
import { useEffect, useState } from 'react'
import { appPath } from '@/lib/base-path'

type Plan = { id: string; title: string; status: string; job_status: string | null; error: string | null; progress: Record<string,number> | null }
const labels: Record<string,string> = { start: 'Iniciar', pause: 'Pausar', resume: 'Retomar', cancel: 'Cancelar', retry: 'Repetir falhas', approve: 'Aprovar revisões válidas' }

export function EditorialBatchesClient() {
  const [plans,setPlans] = useState<Plan[]>([])
  const [page,setPage] = useState(1)
  const [next,setNext] = useState(false)
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  const [refresh,setRefresh] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    fetch(appPath(`/api/editorial/batches?page=${page}`), { cache: 'no-store', signal: controller.signal })
      .then(async r => { if (!r.ok) throw new Error('Falha ao carregar lotes.'); return r.json() as Promise<{ plans: Plan[]; hasNext: boolean }> })
      .then(data => { setPlans(data.plans); setNext(data.hasNext) })
      .catch(e => { if (!controller.signal.aborted) setError(String(e)) })
    return () => controller.abort()
  }, [page,refresh])
  async function act(plan: Plan, action: string) {
    if (action === 'cancel' && !window.confirm('Cancelar este lote?')) return
    setBusy(true); setError('')
    try {
      const r = await fetch(appPath('/api/editorial/batches'), { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ planId: plan.id, action }) })
      const body = await r.json() as { error?: string; blocked?: unknown[] }
      if (!r.ok) throw new Error(body.error ?? 'Comando recusado.')
      if (body.blocked?.length) setError(`${body.blocked.length} revisão(ões) bloqueada(s). Confira os criativos.`)
      setRefresh(v => v + 1)
    } catch (e) { setError(e instanceof Error ? e.message : 'Falha no comando.') }
    finally { setBusy(false) }
  }
  return <section className="bridge-section">
    {error && <p role="alert">{error}</p>}
    {plans.map(p => <article className="card" key={p.id}>
      <h2>{p.title}</h2><p>Plano {p.status} · lote {p.job_status ?? 'sem job'}</p>
      <p>{Object.entries(p.progress ?? {}).map(([k,v]) => `${k}: ${v}`).join(' · ')}</p>
      {p.error && <p role="alert">{p.error}</p>}
      <div className="action-row">{(p.job_status === 'active' || p.job_status === 'pending' ? ['pause','cancel']
        : p.job_status === 'paused' ? ['resume','cancel'] : p.job_status === 'failed' ? ['retry','cancel']
        : p.job_status === 'completed' ? ['approve'] : p.status === 'approved' ? ['start'] : []).map(a =>
          <button key={a} disabled={busy} onClick={() => void act(p,a)}>{labels[a]}</button>)}</div>
    </article>)}
    <button disabled={page === 1} onClick={() => setPage(p => p-1)}>Anterior</button>
    <button disabled={!next} onClick={() => setPage(p => p+1)}>Próxima</button>
  </section>
}
