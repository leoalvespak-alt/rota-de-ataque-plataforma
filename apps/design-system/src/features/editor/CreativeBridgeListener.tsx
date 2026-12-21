import { useCallback, useEffect, useRef, useState } from 'react'
import { z } from 'zod'
import { apiFetch, ApiClientError } from '@/lib/api/client'
import { projectDocumentSchema } from '@/domain/documents'
import { loadProjectIntoLegacyStores } from '@/domain/adapters'
import { captureProjectDocument } from '@/domain/editorial-project-session'
import { loadEditorialCache, saveEditorialCache, type EditorialProjectSession } from '@/domain/editorial-project-cache'
import { ProjectRepository } from '@/domain/repositories'
import { useProjectSessionStore } from '@/stores/useProjectSessionStore'
import { useEditorStore } from '@/stores/useEditorStore'
import { useDecorStore } from '@/stores/useDecorStore'
import { useSeriesStore } from '@/stores/useSeriesStore'

const CreativePayload = z.object({
  schema_version: z.enum(['1.0', '2.0']),
  content_item_id: z.string().uuid(),
  variant_id: z.string().uuid(),
  opportunity_id: z.string().uuid().nullable(),
  campaign_id: z.string().uuid().nullable(),
  thesis: z.string().min(1),
  topic: z.string().min(1),
  hook: z.string().min(1),
  copy: z.string(),
  cta: z.string().nullable(),
  format: z.string(),
  slide_structure: z.array(z.record(z.string(), z.unknown())).max(20),
  media_requirements: z.record(z.string(), z.unknown()),
  template_recommendation: z.string().nullable(),
  source_references: z.array(z.object({ label: z.string(), url: z.string().url() })).max(20),
  correlation_id: z.string().uuid(),
  revision: z.number().int().positive().optional(),
  design_project_id: z.string().uuid().nullable().optional(),
  account_id: z.string().uuid().nullable().optional(),
}).strict()

type BridgePayload = z.infer<typeof CreativePayload>

const VerifiedAsset = z.object({
  receiptId: z.string().uuid(),
  objectId: z.string().min(1).optional(),
  storageRef: z.string().min(3),
  filename: z.string().min(1),
  order: z.number().int().min(1),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp']),
  checksum: z.string().regex(/^[0-9a-f]{64}$/iu),
  sizeBytes: z.number().int().positive(),
  altText: z.string().max(1000).optional(),
})
type VerifiedAsset = z.infer<typeof VerifiedAsset>

async function readAsBase64(file: File): Promise<string> {
  const buffer = await file.arrayBuffer()
  const bytes = new Uint8Array(buffer)
  let binary = ''
  for (let index = 0; index < bytes.length; index += 1) {
    binary += String.fromCharCode(bytes[index] ?? 0)
  }
  return btoa(binary)
}

export function CreativeBridgeListener() {
  const [payload, setPayload] = useState<BridgePayload | null>(null)
  const [deliveryId, setDeliveryId] = useState<string | null>(null)
  const [assets, setAssets] = useState<VerifiedAsset[]>([])
  const [uploading, setUploading] = useState(false)
  const [copy, setCopy] = useState('')
  const [statusMessage, setStatusMessage] = useState('')
  const session = useRef<EditorialProjectSession | null>(null)
  const copyRef = useRef('')
  const [conflict, setConflict] = useState<{ server: EditorialProjectSession; local: EditorialProjectSession } | null>(null)
  const [saving, setSaving] = useState(false)

  const activate = (project: EditorialProjectSession, next: BridgePayload) => {
    session.current = project
    useProjectSessionStore.getState().setProject(project.document)
    loadProjectIntoLegacyStores(project.document)
    const caption = project.document.editorialCaption ?? next.copy
    copyRef.current = caption
    setCopy(caption)
    setPayload({ ...next, design_project_id: project.id })
    setStatusMessage(`Projeto ${project.id} aberto, versão ${project.document_version}.`)
  }

  const cacheCurrent = useCallback(async () => {
    if (!session.current || !deliveryId) return null
    const document = captureProjectDocument(session.current.document)
    if (!document) return null
    const next = { ...session.current, document: { ...document, editorialCaption: copyRef.current }, pending: true }
    session.current = next
    await saveEditorialCache(deliveryId, next)
    return next
  }, [deliveryId])

  const saveRemote = async () => {
    const current = await cacheCurrent()
    if (!current) return false
    setSaving(true)
    try {
      const result = await apiFetch<{ documentVersion: number }>(`/editorial-projects/${current.id}`, {
        method: 'PUT', body: JSON.stringify({ expectedVersion: current.document_version, revision: current.editorial_revision, document: current.document }),
      })
      const saved = { ...current, document_version: result.documentVersion, pending: false }
      session.current = saved
      if (deliveryId) await saveEditorialCache(deliveryId, saved)
      setStatusMessage(`Projeto salvo, versão ${result.documentVersion}.`)
      return true
    } catch (error) {
      setStatusMessage(`Cópia local preservada. ${error instanceof Error ? error.message : 'Falha ao salvar'}`)
      return false
    } finally { setSaving(false) }
  }

  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return
      if (event.data?.type === 'editor-return-confirmed') {
        const res = event.data as { ok?: boolean; revision?: number; error?: string; replay?: boolean }
        setStatusMessage(
          res.ok
            ? (res.replay ? `Retorno já confirmado (rev ${res.revision ?? '?'}).` : `Retorno salvo no Prospector (rev ${res.revision ?? '?'}).`)
            : `Falha no retorno: ${res.error ?? 'erro desconhecido'}.`,
        )
        return
      }
      if (event.data?.type !== 'editor-prefill') return
      if (window.opener && event.source !== window.opener) return

      const parsed = CreativePayload.safeParse(event.data.payload)
      const delivery = z.string().uuid().safeParse(event.data.deliveryId)
      if (!parsed.success || !delivery.success) return
      const next = parsed.data
      void (async () => {
        try {
          setStatusMessage('Abrindo projeto editorial…')
          const cached = await loadEditorialCache(delivery.data)
          let project: EditorialProjectSession
          try {
            const remote = await apiFetch<{ id: string; document: unknown; document_version: number; editorial_revision: number }>('/editorial-projects/open', {
              method: 'POST', body: JSON.stringify({ deliveryId: delivery.data }),
            })
            project = { ...remote, document: projectDocumentSchema.parse(remote.document) }
          } catch (error) {
            if (!cached || !(error instanceof ApiClientError) || !['network', 'timeout'].includes(error.kind)) throw error
            project = cached
          }
          const old = useProjectSessionStore.getState().project
          if (old && old.id !== project.id) await new ProjectRepository().save(captureProjectDocument(old) ?? old, true)
          setDeliveryId(delivery.data); setAssets([])
          if (cached?.pending && cached.document_version !== project.document_version) {
            setConflict({ server: project, local: cached }); setPayload(next); return
          }
          if (cached?.pending) project = cached
          activate(project, next)
          if (event.source instanceof Window) event.source.postMessage({ type: 'editor-prefill-received', correlationId: next.correlation_id, revision: next.revision ?? 1 }, { targetOrigin: event.origin })
        } catch (error) { setStatusMessage(`Falha ao abrir: ${error instanceof Error ? error.message : 'erro desconhecido'}`) }
      })()
    }
    window.addEventListener('message', receive)
    window.opener?.postMessage({ type: 'design-system-ready' }, window.location.origin)
    return () => window.removeEventListener('message', receive)
  }, [])

  useEffect(() => {
    if (!deliveryId) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const schedule = () => { clearTimeout(timer); timer = setTimeout(() => { void cacheCurrent().catch(() => undefined) }, 600) }
    const subscriptions = [useEditorStore.subscribe(schedule), useDecorStore.subscribe(schedule), useSeriesStore.subscribe(schedule)]
    return () => { clearTimeout(timer); subscriptions.forEach(unsubscribe => unsubscribe()) }
  }, [deliveryId, cacheCurrent])

  useEffect(() => {
    if (!deliveryId || !session.current) return
    const timer = setTimeout(() => { void cacheCurrent().catch(() => undefined) }, 600)
    return () => clearTimeout(timer)
  }, [copy, deliveryId, cacheCurrent])

  if (!payload || !window.opener) return null

  const projectId = payload.design_project_id ?? payload.correlation_id

  const handleUpload = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || !deliveryId || !payload.revision) return
    const files = Array.from(fileList).slice(0, 10)
    setUploading(true)
    setStatusMessage('Enviando arte para o storage verificado…')
    try {
      const payloadFiles = await Promise.all(files.map(async (file, index) => ({
        filename: file.name,
        mimeType: (file.type === 'image/jpeg' || file.type === 'image/webp' ? file.type : 'image/png') as 'image/png' | 'image/jpeg' | 'image/webp',
        order: assets.length + index + 1,
        dataBase64: await readAsBase64(file),
      })))
      const body = await apiFetch<{ assets?: unknown; error?: string }>('/creative-uploads', {
        method: 'POST',
        body: JSON.stringify({ deliveryId, projectId, revision: payload.revision, files: payloadFiles }),
      })
      const parsedAssets = z.array(VerifiedAsset).parse(body.assets)
      setAssets((current) => [...current, ...parsedAssets])
      setStatusMessage(`${parsedAssets.length} arquivo(s) verificados no servidor.`)
    } catch (error) {
      setStatusMessage(`Falha no upload: ${error instanceof Error ? error.message : 'erro desconhecido'}.`)
    } finally {
      setUploading(false)
    }
  }

  const handleSendReturn = async () => {
    if (assets.length === 0 || !await saveRemote()) return
    window.opener?.postMessage(
      {
        type: 'editor-return',
        correlationId: payload.correlation_id,
        result: {
          expectedRevision: payload.revision,
          editorProjectId: projectId,
          copy,
          caption: copy,
          assets,
        },
      },
      window.location.origin,
    )
    setStatusMessage('Enviando manifesto e copy ao Prospector…')
  }

  return (
    <aside className="creative-bridge-return" aria-label="Retorno para o Prospector">
      <strong>Retornar ao Prospector (rev {payload.revision ?? 1})</strong>
      {conflict && <div role="alert">Há uma versão local pendente e uma versão mais recente no servidor.
        <button type="button" onClick={() => { activate(conflict.server, payload); setConflict(null) }}>Abrir versão do servidor</button>
        <button type="button" onClick={() => { activate({ ...conflict.local, document_version: conflict.server.document_version, pending: true }, payload); setConflict(null) }}>Manter versão local para salvar</button>
      </div>}
      <button type="button" disabled={saving || !!conflict} onClick={() => void saveRemote()}>Salvar projeto</button>
      {payload.source_references.length > 0 && (
        <small>{payload.source_references.length} fonte(s) vinculada(s) · {payload.slide_structure.length} slide(s)</small>
      )}
      <label>
        Arquivos exportados (upload verificado, sem digitar referência)
        <input type="file" multiple accept="image/png,image/jpeg,image/webp" disabled={uploading || !!conflict} onChange={(event) => void handleUpload(event.target.files)} />
      </label>
      {assets.length > 0 && (
        <small>{assets.map((asset) => `#${asset.order} ${asset.filename} (${asset.width}x${asset.height}, ${(asset.sizeBytes / 1024).toFixed(0)} kB)`).join(' · ')}</small>
      )}
      <label>
        Legenda / copy final
        <textarea value={copy} onChange={(event) => { copyRef.current = event.target.value; setCopy(event.target.value) }} rows={3} />
      </label>
      <button type="button" disabled={assets.length === 0 || uploading || saving || !!conflict} onClick={() => void handleSendReturn()}>
        Enviar manifesto e copy
      </button>
      {statusMessage && <small role="status">{statusMessage}</small>}
    </aside>
  )
}
