'use client'
import { useState } from 'react'
import { appPath } from '@/lib/base-path'

export interface InboxActionData {
  id: string; eventKind: string; operatorId: string | null; notes: Array<{ text: string }>
  draft: string | null; version: number; replyState: string | null; canReply: boolean
}

export function SocialInboxActions({ event, refresh }: { event: InboxActionData; refresh: () => void }) {
  const [draft, setDraft] = useState(event.draft ?? '')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function act(action: string, text?: string) {
    setBusy(true); setError('')
    try {
      const response = await fetch(appPath(`/api/inbox/${event.id}/action`), { method: 'POST',
        headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action, text, version: event.version }) })
      const body = await response.json() as { error?: string }
      if (!response.ok) throw new Error(body.error ?? 'Falha ao salvar.')
      refresh()
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Falha ao salvar.') }
    finally { setBusy(false) }
  }
  return <details>
    <summary>Atendimento</summary>
    <p>Responsável: {event.operatorId ?? 'Sem atribuição'}</p>
    {event.notes?.map((n, i) => <p key={i}>{n.text}</p>)}
    <div className="action-row">
      <button disabled={busy} onClick={() => void act('triage')}>Triar</button>
      <button disabled={busy} onClick={() => void act('assign')}>Assumir</button>
      <button disabled={busy} onClick={() => void act('resolve')}>Resolver</button>
      <button disabled={busy} onClick={() => void act('discard')}>Descartar</button>
    </div>
    <label>Nota <textarea value={note} onChange={e => setNote(e.target.value)} /></label>
    <button disabled={busy || !note.trim()} onClick={() => void act('note', note)}>Salvar nota</button>
    {event.eventKind === 'direct_message' && <>
      <label>Rascunho de resposta <textarea value={draft} onChange={e => setDraft(e.target.value)} /></label>
      <button disabled={busy || !draft.trim()} onClick={() => void act('draft', draft)}>Salvar rascunho</button>
      <button disabled={busy || !event.canReply || !event.draft || draft !== event.draft || Boolean(event.replyState)}
        onClick={() => { if (window.confirm('Enviar esta resposta ao Instagram?')) void act('send') }}>Enviar resposta</button>
      {event.replyState && <p>Resposta {event.replyState}</p>}
    </>}
    {error && <p role="alert">{error}</p>}
  </details>
}
