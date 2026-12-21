'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createColumnHelper, gridFeatures } from '@plataforma/ui-bridge'
import { DataGrid, EmptyState, PageHeader, StatusBadge } from '@plataforma/ui-bridge'
import { appPath } from '@/lib/base-path'

type Payload = Record<string, unknown> & {
  correlation_id?: string
  thesis?: string
  hook?: string
  copy?: string
  revision?: number
  format?: string
  slide_structure?: unknown[]
}
type Delivery = {
  id: string
  content_item_id: string
  variant_id: string
  status: string
  schema_version: string
  correlation_id: string
  payload: Payload
  return_payload?: { revision?: number; assetIds?: string[] } | null
  created_at: string
}
const column = createColumnHelper<typeof gridFeatures, Delivery>()

export default function CreativeBridge() {
  const [deliveries, setDeliveries] = useState<Delivery[]>([])
  const [payload, setPayload] = useState<Payload | null>(null)
  const [deliveryId, setDeliveryId] = useState<string | null>(null)
  const [status, setStatus] = useState('Selecione uma entrega ou abra uma oportunidade aprovada.')
  const editor = useRef<Window | null>(null)

  const loadDeliveries = useCallback(async () => {
    const response = await fetch(appPath('/api/creative-bridge'), { cache: 'no-store' })
    const raw = await response.text()
    const body = raw && response.headers.get('content-type')?.includes('application/json') ? JSON.parse(raw) as { deliveries?: Delivery[]; error?: string } : {}
    if (!response.ok) throw new Error(body.error ?? 'Falha ao carregar entregas')
    setDeliveries(body.deliveries ?? [])
  }, [])

  useEffect(() => {
    const opportunity = new URLSearchParams(location.search).get('opportunity')
    const task = opportunity
      ? fetch(appPath(`/api/content-opportunities/${opportunity}/creative`), { method: 'POST' }).then(async (response) => {
          const body = await response.json() as { payload?: Payload; delivery?: Delivery; resumed?: boolean; error?: string }
          if (!response.ok || !body.payload) throw new Error(body.error ?? 'Oportunidade indisponível')
          setPayload(body.payload)
          setDeliveryId(body.delivery?.id ?? null)
          setStatus(body.resumed ? 'Entrega existente retomada e pronta para o editor.' : 'Entrega criada e pronta para o editor.')
        })
      : Promise.resolve()
    void task.then(loadDeliveries).catch((error) => setStatus(error instanceof Error ? error.message : 'Erro ao carregar'))
    window.opener?.postMessage({ type: 'creative-bridge-ready' }, location.origin)
  }, [loadDeliveries])

  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== location.origin) return
      if (editor.current && event.source !== editor.current) return
      if (event.data?.type === 'design-system-ready' && payload) {
        ;(event.source as Window | null)?.postMessage({ type: 'editor-prefill', payload, deliveryId }, { targetOrigin: location.origin })
        setStatus('Conteúdo entregue ao editor.')
      }
      if (event.data?.type === 'editor-prefill-received') {
        if (payload?.correlation_id && event.data.correlationId && event.data.correlationId !== payload.correlation_id) return
        setStatus('Editor carregou o conteúdo.')
        if (deliveryId) {
          void fetch(appPath(`/api/creative-bridge/${deliveryId}`), {
            method: 'PATCH',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ status: 'accepted' }),
          }).then(loadDeliveries)
        }
      }
      if (event.data?.type === 'editor-return' && deliveryId) {
        if (payload?.correlation_id && event.data.correlationId && event.data.correlationId !== payload.correlation_id) {
          setStatus('Correlação divergente ignorada.')
          return
        }
        const result = event.data.result as {
          idempotencyKey?: string
          expectedRevision?: number
          storageRef?: string
          assets?: unknown[]
          copy?: string
          caption?: string
          editorProjectId?: string
        } | undefined
        if (!result?.storageRef && (!Array.isArray(result?.assets) || result.assets.length === 0)) {
          setStatus('O editor devolveu um resultado sem manifesto de ativos.')
          return
        }
        const sourceWin = event.source as Window | null
        void fetch(appPath(`/api/creative-bridge/${deliveryId}/return`), {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(result),
        })
          .then(async (response) => ({ response, body: await response.json().catch(() => ({})) as { ok?: boolean; revision?: number; replay?: boolean; error?: string; message?: string } }))
          .then(({ response, body }) => {
            if (!response.ok) {
              const errMsg = body.message ?? body.error ?? 'Não foi possível persistir o retorno'
              sourceWin?.postMessage({ type: 'editor-return-confirmed', ok: false, error: errMsg }, { targetOrigin: location.origin })
              throw new Error(errMsg)
            }
            sourceWin?.postMessage({ type: 'editor-return-confirmed', ok: true, revision: body.revision, replay: body.replay }, { targetOrigin: location.origin })
            setStatus(body.replay ? `Retorno repetido (idempotente, rev ${body.revision ?? '?'}).` : `Manifesto e copy retornaram para revisão humana (rev ${body.revision ?? '?'}).`)
            return loadDeliveries()
          })
          .catch((error) => setStatus(error instanceof Error ? error.message : 'Falha ao receber o retorno.'))
      }
    }
    window.addEventListener('message', receive)
    return () => window.removeEventListener('message', receive)
  }, [deliveryId, loadDeliveries, payload])

  const columns = useMemo(() => [
    column.accessor((row) => String(row.payload.thesis ?? row.payload.hook ?? row.content_item_id), { id: 'title', header: 'Entrega', cell: (info) => <strong>{info.getValue()}</strong> }),
    column.accessor('schema_version', { header: 'Contrato' }),
    column.accessor('status', { header: 'Status', cell: (info) => <StatusBadge status={info.getValue()} /> }),
    column.accessor((row) => row.return_payload?.assetIds?.length ?? 0, { id: 'assets', header: 'Ativos' }),
    column.accessor('created_at', { header: 'Criada em', cell: (info) => new Date(info.getValue()).toLocaleString('pt-BR') }),
    column.display({ id: 'actions', header: 'Ações', cell: ({ row }) => <button className="bridge-button" onClick={() => { setPayload(row.original.payload); setDeliveryId(row.original.id); setStatus('Entrega selecionada.') }}>Selecionar</button> }),
  ], [])

  function openEditor() {
    if (!payload) return
    const editorUrl = process.env.NEXT_PUBLIC_DESIGN_SYSTEM_URL ?? window.location.origin
    editor.current = window.open(`${editorUrl.replace(/\/$/, '')}/criar`, 'design-system')
    setStatus(editor.current ? 'Abrindo editor…' : 'O navegador bloqueou a nova janela.')
  }

  return (
    <main className="page">
      <PageHeader title="Ponte criativa" subtitle="Entregas persistentes, versionadas e idempotentes entre o Prospector e o editor visual" />
      <section style={{ marginTop: 'var(--space-4)' }}>
        <h2>Entregas</h2>
        {deliveries.length ? <DataGrid columns={columns} data={deliveries} enableSorting enableSelection={false} /> : <EmptyState message="Nenhuma entrega criativa foi criada." />}
      </section>
      <section className="card creative-preview" style={{ marginTop: 'var(--space-6)' }}>
        <h2>Prévia da sessão</h2>
        <StatusBadge status={status} />
        {payload ? (
          <div style={{ marginTop: 'var(--space-4)' }}>
            <p className="eyebrow">Contrato {String(payload.schema_version ?? 'desconhecido')} · {String(payload.format ?? '—')} · rev {String(payload.revision ?? 1)}</p>
            <h2>{String(payload.hook ?? payload.thesis ?? 'Sem título')}</h2>
            <p>{String(payload.copy ?? '')}</p>
            <small>Correlação: {String(payload.correlation_id ?? 'não informada')} · Slides: {Array.isArray(payload.slide_structure) ? payload.slide_structure.length : 0}</small>
            <div className="action-row">
              <button className="bridge-button" data-variant="primary" onClick={openEditor}>Abrir no editor visual</button>
            </div>
            <p>O retorno exige manifesto verificado de arquivos e invalida aprovações anteriores ao gerar nova revisão.</p>
          </div>
        ) : <EmptyState message={status} />}
      </section>
    </main>
  )
}
