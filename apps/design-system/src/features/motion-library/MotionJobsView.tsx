import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { API_BASE, apiFetch } from '@/lib/api/client'
import { downloadBlob } from './draft'
import type { MotionSelection } from './contract'

interface Job {
  id: string
  status: 'queued' | 'preparing' | 'rendering' | 'validating' | 'ready' | 'failed' | 'canceled'
  releaseId: string
  selection: MotionSelection
  error?: string
  cancelRequested: boolean
  createdAt: string
  result?: { duration: number; width: number; height: number; captions?: boolean }
}
const labels: Record<Job['status'], string> = {
  queued: 'Na fila', preparing: 'Preparando', rendering: 'Renderizando', validating: 'Validando',
  ready: 'Pronto', failed: 'Falhou', canceled: 'Cancelado',
}
const button = 'rounded-md border border-ui-border px-3 py-2 text-sm hover:bg-ui-panel2'
export function MotionJobsView() {
  const [jobs, setJobs] = useState<Job[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const refresh = useCallback(async () => {
    try { setJobs((await apiFetch<{ jobs: Job[] }>('/motion/jobs')).jobs); setError('') }
    catch (e) { setError(String(e instanceof Error ? e.message : e)) }
    finally { setLoading(false) }
  }, [])
  useEffect(() => {
    let active = true
    queueMicrotask(() => { if (active) void refresh() })
    const timer = window.setInterval(() => void refresh(), 10000)
    return () => { active = false; window.clearInterval(timer) }
  }, [refresh])
  const action = async (job: Job, type: 'cancel' | 'retry') => {
    try {
      await apiFetch(`/motion/jobs/${job.id}/${type}`, { method: 'POST',
        ...(type === 'retry' ? { headers: { 'Idempotency-Key': crypto.randomUUID() } } : {}) })
      await refresh()
    } catch (e) { setError(String(e instanceof Error ? e.message : e)) }
  }
  return <main className="flex-1 overflow-auto bg-ui-panel2 p-5 text-ui-text">
    <div className="mx-auto max-w-5xl space-y-4">
      <Link to="/renders" className="text-sm underline">Voltar aos renders</Link>
      <h1 className="text-2xl font-semibold">Renders de vídeo</h1>
      <Link to="/biblioteca/motion" className={button}>Abrir Biblioteca Motion</Link>
      {error && <p role="alert">{error}</p>}
      {loading && <p>Carregando jobs…</p>}
      {!loading && !jobs.length && <p>Nenhum vídeo enviado.</p>}
      {jobs.map(job => <article key={job.id} className="space-y-2 rounded-lg border border-ui-border bg-ui-panel p-4">
        <h2 className="font-semibold">Vídeo {job.id.slice(0, 8)}</h2>
        <p className="text-sm">{labels[job.status]} · {new Date(job.createdAt).toLocaleString('pt-BR')}</p>
        {job.error && <p role="alert">{job.error}</p>}
        {job.result && <p className="text-sm text-ui-muted">{job.result.width} × {job.result.height} · {job.result.duration.toFixed(1)}s</p>}
        <div className="flex flex-wrap gap-2">
          {['queued', 'preparing', 'rendering', 'validating'].includes(job.status) &&
            <button className={button} disabled={job.cancelRequested} onClick={() => void action(job, 'cancel')}>Cancelar</button>}
          {['failed', 'canceled'].includes(job.status) && <button className={button} onClick={() => void action(job, 'retry')}>Tentar novamente</button>}
          {job.status === 'ready' && (job.result?.captions ? ['mp4', 'srt', 'vtt'] : ['mp4']).map(format =>
            <a key={format} className={button} href={`${API_BASE}/motion/jobs/${job.id}/download?format=${format}`}>Baixar {format.toUpperCase()}</a>)}
          <button className={button} onClick={() => downloadBlob(new Blob([JSON.stringify(job.selection, null, 2)], { type: 'application/json' }), 'proximo-video.json')}>Baixar seleção</button>
        </div>
      </article>)}
    </div>
  </main>
}
