'use client'

import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'
import { Button, Dialog, EmptyState, InputField, StatusBadge, TextareaField, toast } from '@plataforma/ui-bridge'
import { appPath } from '@/lib/base-path'
import { editorialLocalTime, editorialTimeToUtc } from '@plataforma/shared/client'

interface AccountOption {
  id: string
  username: string
  role: string
  status: string
}

interface TransitionEntry {
  command: string
  fromState: string | null
  toState: string
  actorId: string
  revision: number
  reason: string | null
  createdAt: string
}

interface PublicationItem {
  id: string
  title: string | null
  caption: string | null
  channel: string | null
  format: string | null
  status: string
  editorial_state: string
  revision: number
  approved_by: string | null
  approved_revision: number | null
  scheduled_for: string | null
  published_at: string | null
  timezone: string | null
  origin: string | null
  thesis_title: string | null
  account_id: string | null
  account_username: string | null
  finding_id: string | null
  content_item_id: string | null
  design_project_id: string | null
  media_asset_ref: string | null
  media_manifest: Array<{ order?: number; storageRef?: string; url?: string; filename?: string; mimeType?: string }> | null
  ig_media_id: string | null
  external_id: string | null
  external_permalink: string | null
  blocked_reason: string | null
  state_reason: string | null
  recent_transitions: TransitionEntry[] | null
}

type ModalKind = 'schedule' | 'account' | 'visual-review' | 'cancel' | 'confirm-manual' | null

const STATE_OPTIONS = [
  { value: '', label: 'Todos os estados' },
  { value: 'awaiting_facts', label: 'Aguardando fatos' },
  { value: 'producing', label: 'Em produção' },
  { value: 'awaiting_review', label: 'Aguardando revisão' },
  { value: 'ready_for_queue', label: 'Pronto para fila' },
  { value: 'scheduled', label: 'Agendado' },
  { value: 'uncertain_result', label: 'Resultado incerto' },
  { value: 'published', label: 'Publicado' },
  { value: 'expired', label: 'Expirado' },
  { value: 'blocked', label: 'Bloqueado' },
  { value: 'cancelled', label: 'Cancelado' },
  { value: 'failed', label: 'Falhou' },
]

export function CalendarQueueClient({ initialItemId }: { initialItemId?: string }) {
  const [items, setItems] = useState<PublicationItem[]>([])
  const [accounts, setAccounts] = useState<AccountOption[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [stateFilter, setStateFilter] = useState('')
  const [channelFilter, setChannelFilter] = useState('')
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [totalPages, setTotalPages] = useState(1)
  const [modal, setModal] = useState<ModalKind>(null)
  const [active, setActive] = useState<PublicationItem | null>(null)
  const [busy, setBusy] = useState(false)
  const [dialogError, setDialogError] = useState('')
  const [scheduledFor, setScheduledFor] = useState('')
  const [timezone, setTimezone] = useState('America/Sao_Paulo')
  const [accountId, setAccountId] = useState('')
  const [reason, setReason] = useState('')
  const [visualConfirmed, setVisualConfirmed] = useState(false)
  const [externalId, setExternalId] = useState('')
  const [permalink, setPermalink] = useState('')

  const load = useCallback(async (targetPage = page) => {
    setLoading(true)
    setError('')
    try {
      const qs = new URLSearchParams({ page: String(targetPage), pageSize: '20' })
      if (search.trim()) qs.set('q', search.trim())
      if (stateFilter) qs.set('state', stateFilter)
      if (channelFilter) qs.set('channel', channelFilter)
      if (initialItemId) qs.set('item', initialItemId)
      const res = await fetch(appPath(`/api/publications?${qs}`), { cache: 'no-store' })
      const body = await res.json() as { items?: PublicationItem[]; accounts?: AccountOption[]; total?: number; totalPages?: number; error?: string }
      if (!res.ok) throw new Error(body.error ?? 'Falha ao carregar fila editorial.')
      setItems(body.items ?? [])
      setAccounts(body.accounts ?? [])
      setTotal(body.total ?? 0)
      setTotalPages(body.totalPages ?? 1)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro inesperado.')
    } finally {
      setLoading(false)
    }
  }, [channelFilter, initialItemId, page, search, stateFilter])

  useEffect(() => { void load(page) }, [load, page])

  async function runCommand(item: PublicationItem, payload: Record<string, unknown>, label: string) {
    setBusy(true)
    setDialogError('')
    try {
      const res = await fetch(appPath(`/api/publications/${item.id}/command`), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...payload, expectedRevision: item.revision }),
      })
      const body = await res.json() as { message?: string; error?: string }
      if (!res.ok) throw new Error(body.message ?? body.error ?? 'Comando recusado.')
      toast.success(label)
      setModal(null)
      await load(page)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erro ao executar comando.'
      setDialogError(msg)
      toast.error(msg)
    } finally {
      setBusy(false)
    }
  }

  async function downloadAssistedPack(item: PublicationItem) {
    try {
      const response = await fetch(appPath(`/api/publications/${item.id}/assisted-pack?revision=${item.revision}`))
      if (!response.ok) throw new Error('Não foi possível preparar o pacote desta revisão.')
      const url = URL.createObjectURL(await response.blob())
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `pacote-${item.id}-rev${item.revision}.zip`
      anchor.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Falha ao baixar pacote.')
    }
  }

  return (
    <section className="bridge-section" style={{ display: 'grid', gap: 'var(--space-4)' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <input
          type="search"
          placeholder="Buscar por título, legenda ou origem…"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1) }}
          style={{ minWidth: 240, flex: 1 }}
        />
        <select value={stateFilter} onChange={(e) => { setStateFilter(e.target.value); setPage(1) }}>
          {STATE_OPTIONS.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
        </select>
        <select value={channelFilter} onChange={(e) => { setChannelFilter(e.target.value); setPage(1) }}>
          <option value="">Todos os canais</option>
          <option value="instagram">Instagram</option>
          <option value="threads">Threads</option>
        </select>
        <Button size="sm" onClick={() => void load(page)}>Atualizar</Button>
      </div>

      <small className="module-meta">{total} registro(s) · página {page} de {totalPages} · fuso operacional: America/Sao_Paulo</small>
      {error && <p role="alert" style={{ color: 'var(--status-error)' }}>{error}</p>}

      {loading ? (
        <p aria-busy="true">Carregando fila e calendário…</p>
      ) : items.length === 0 ? (
        <EmptyState message="Nenhum criativo encontrado para este filtro." />
      ) : (
        <div style={{ display: 'grid', gap: 12 }}>
          {items.map((item) => {
            const hasMedia = Boolean(item.media_asset_ref) || (Array.isArray(item.media_manifest) && item.media_manifest.length > 0)
            return (
              <article key={item.id} className="card" style={{ padding: 14, display: 'grid', gap: 8 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                  <div style={{ minWidth: 0 }}>
                    <strong>{item.title ?? item.caption?.slice(0, 72) ?? 'Sem título'}</strong>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
                      ID <code>{item.id.slice(0, 8)}</code> · rev {item.revision} · {item.channel ?? '—'} / {item.format ?? '—'} · origem: {item.origin ?? 'manual'}
                      {item.thesis_title ? ` · tese: ${item.thesis_title}` : ''}
                    </div>
                  </div>
                  <StatusBadge status={item.editorial_state} />
                </div>

                {item.caption && <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0 }}>{item.caption.slice(0, 220)}{item.caption.length > 220 ? '…' : ''}</p>}

                <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', fontSize: 12 }}>
                  <span>Agenda: {item.scheduled_for ? `${new Date(item.scheduled_for).toLocaleString('pt-BR')} (${item.timezone ?? 'UTC'})` : 'sem horário'}</span>
                  <span>Conta: {item.account_username ?? 'não definida'}</span>
                  <span>Mídia: {hasMedia ? `sim (${item.media_manifest?.length || 1} arquivo)` : 'ausente'}</span>
                  <span>Aprovação: {item.approved_by ? `${item.approved_by} (rev ${item.approved_revision ?? '?'})` : 'pendente'}</span>
                </div>

                {item.blocked_reason && (
                  <small style={{ color: 'var(--status-error)' }}>Bloqueios ativos: {item.blocked_reason}</small>
                )}

                {item.external_permalink && (
                  <small>
                    Confirmação: <a href={item.external_permalink} target="_blank" rel="noreferrer">Ver publicação no canal</a>
                    {item.ig_media_id || item.external_id ? ` · ID ${item.ig_media_id ?? item.external_id}` : ''}
                  </small>
                )}

                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  <Button size="sm" variant="secondary" disabled={busy || item.editorial_state === 'published' || item.editorial_state === 'cancelled'} onClick={() => {
                    setActive(item)
                    setAccountId(item.account_id ?? '')
                    setDialogError('')
                    setModal('account')
                  }}>Vincular conta</Button>
                  <Button size="sm" variant="secondary" disabled={busy} onClick={() => {
                    if (item.media_manifest?.length || item.media_asset_ref) {
                      setActive(item); setVisualConfirmed(false); setDialogError(''); setModal('visual-review')
                    } else void runCommand(item, { command: 'approve' }, 'Revisão aprovada.')
                  }}>
                    Aprovar rev {item.revision}
                  </Button>
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={busy}
                    onClick={() => {
                      setActive(item)
                      setTimezone(item.timezone ?? 'America/Sao_Paulo')
                      const base = new Date(Date.now() + 2 * 3_600_000)
                        setScheduledFor(editorialLocalTime(item.scheduled_for ?? base, item.timezone ?? 'America/Sao_Paulo'))
                      setReason('')
                      setDialogError('')
                      setModal('schedule')
                    }}
                  >
                    Agendar / Reagendar
                  </Button>
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={() => {
                      setActive(item)
                      setExternalId(item.external_id ?? item.ig_media_id ?? '')
                      setPermalink(item.external_permalink ?? '')
                      setReason('')
                      setDialogError('')
                      setModal('confirm-manual')
                    }}
                  >
                    Confirmar postagem
                  </Button>
                  <Button size="sm" onClick={() => void downloadAssistedPack(item)}>Baixar pacote</Button>
                  <a className="bridge-button" href={item.design_project_id ? `/criar?projectId=${encodeURIComponent(item.design_project_id)}` : '/teses/calendario'} target="_blank" rel="noreferrer">
                    Abrir no Design
                  </a>
                  {item.content_item_id && <Link className="bridge-button" href={`/content-items/${item.content_item_id}`}>Ver conteúdo</Link>}
                  <Button
                    size="sm"
                    variant="quiet"
                    disabled={busy || item.editorial_state === 'published' || item.editorial_state === 'cancelled'}
                    onClick={() => {
                      setActive(item)
                      setReason('')
                      setDialogError('')
                      setModal('cancel')
                    }}
                  >
                    Cancelar
                  </Button>
                </div>

                {item.recent_transitions && item.recent_transitions.length > 0 && (
                  <details style={{ fontSize: 12 }}>
                    <summary>Histórico ({item.recent_transitions.length} transição(ões) recentes)</summary>
                    <ul style={{ margin: '6px 0 0', paddingLeft: 16 }}>
                      {item.recent_transitions.map((tr, idx) => (
                        <li key={`${item.id}-tr-${idx}`}>
                          {new Date(tr.createdAt).toLocaleString('pt-BR')} · <strong>{tr.command}</strong> ({tr.fromState ?? 'novo'} → {tr.toState}) · rev {tr.revision} · {tr.actorId}
                          {tr.reason ? ` — ${tr.reason}` : ''}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}
              </article>
            )
          })}
        </div>
      )}

      {totalPages > 1 && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'flex-end' }}>
          <Button size="sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>Anterior</Button>
          <span style={{ fontSize: 12 }}>Página {page} / {totalPages}</span>
          <Button size="sm" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>Próxima</Button>
        </div>
      )}

      <Dialog
        open={modal !== null}
        busy={busy}
        onOpenChange={(open) => { if (!open && !busy) setModal(null) }}
        title={modal === 'visual-review' ? 'Revisão visual' : modal === 'account' ? 'Vincular conta de destino' : modal === 'schedule' ? 'Agendar publicação' : modal === 'confirm-manual' ? 'Confirmar postagem assistida' : 'Cancelar publicação'}
      >
        <form
          style={{ display: 'grid', gap: 12 }}
          onSubmit={(e) => {
            e.preventDefault()
            if (!active) return
            if (modal === 'visual-review') {
              if (!visualConfirmed) { setDialogError('Confirme a revisão visual das imagens.'); return }
              void runCommand(active, { command: 'approve', visualConfirmed: true }, 'Revisão aprovada.')
            } else if (modal === 'account') {
              if (!accountId) { setDialogError('Selecione uma conta de destino.'); return }
              void runCommand(active, { command: 'edit', accountId }, 'Conta vinculada. Revise a nova versão.')
            } else if (modal === 'schedule') {
              let instant: string
              try { instant = editorialTimeToUtc(scheduledFor, timezone) }
              catch (err) { setDialogError(err instanceof Error ? err.message : 'Fuso inválido.'); return }
              void runCommand(
                active,
                {
                  command: active.editorial_state === 'scheduled' ? 'reschedule' : 'schedule',
                  scheduledFor: instant,
                  timezone,
                  reason: reason || undefined,
                },
                'Agendamento validado e salvo.',
              )
            } else if (modal === 'confirm-manual') {
              void runCommand(
                active,
                {
                  command: 'confirm_assisted_publish',
                  confirmation: {
                    externalId: externalId || undefined,
                    permalink: permalink || undefined,
                    evidenceNote: reason || undefined,
                  },
                },
                'Publicação confirmada com evidência.',
              )
            } else if (modal === 'cancel') {
              void runCommand(active, { command: 'cancel', reason }, 'Publicação cancelada.')
            }
          }}
        >
          {modal === 'visual-review' && active && (
            <>
              <div style={{ display: 'grid', gap: 12, maxHeight: '55vh', overflowY: 'auto' }}>
                {(active.media_manifest ?? []).map((media, index) => (
                  <img key={index} src={appPath(`/api/publications/${active.id}/media/${media.order ?? index + 1}?revision=${active.revision}`)}
                    alt={media.filename ?? `Arte ${index + 1}`} style={{ width: '100%', maxWidth: 360, height: 'auto' }} />
                ))}
              </div>
              {!active.media_manifest?.length && <p role="alert">A mídia não tem manifesto verificável. Retorne a arte pelo Design.</p>}
              <label><input type="checkbox" checked={visualConfirmed} disabled={!active.media_manifest?.length}
                onChange={(e) => setVisualConfirmed(e.target.checked)} /> Conferi as imagens desta revisão.</label>
            </>
          )}
          {modal === 'account' && (
            <label className="editor-field">Conta de destino
              <select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                <option value="">Selecione uma conta…</option>
                {accounts.filter((acc) => acc.role === 'actor' && acc.status === 'HEALTHY').map((acc) => <option key={acc.id} value={acc.id}>{acc.username}</option>)}
              </select>
            </label>
          )}
          {modal === 'schedule' && (
            <>
              <p>Conta de destino: {active?.account_username ?? 'vincule uma conta antes de agendar'}</p>
              <InputField label="Data e horário" type="datetime-local" value={scheduledFor} onChange={(e) => setScheduledFor(e.target.value)} />
              <InputField label="Fuso horário (IANA)" value={timezone} onChange={(e) => setTimezone(e.target.value)} />
              <TextareaField label="Observação (opcional)" value={reason} onChange={(e) => setReason(e.target.value)} rows={2} />
            </>
          )}
          {modal === 'confirm-manual' && (
            <>
              <InputField label="ID externo no canal" value={externalId} onChange={(e) => setExternalId(e.target.value)} />
              <InputField label="Permalink (URL)" type="url" value={permalink} onChange={(e) => setPermalink(e.target.value)} />
              <TextareaField label="Nota / comprovante" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} />
            </>
          )}
          {modal === 'cancel' && (
            <TextareaField label="Motivo do cancelamento" value={reason} onChange={(e) => setReason(e.target.value)} rows={3} />
          )}
          {dialogError && <p role="alert" style={{ color: 'var(--status-error)' }}>{dialogError}</p>}
          <div className="action-row">
            <Button type="button" variant="quiet" disabled={busy} onClick={() => setModal(null)}>Fechar</Button>
            <Button type="submit" variant="primary" disabled={busy}>{busy ? 'Salvando…' : 'Confirmar'}</Button>
          </div>
        </form>
      </Dialog>
    </section>
  )
}
