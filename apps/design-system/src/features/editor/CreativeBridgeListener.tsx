import { useEffect, useState } from 'react'
import { z } from 'zod'
import { useEditorStore } from '@/stores/useEditorStore'
import { useProjectSessionStore } from '@/stores/useProjectSessionStore'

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
  const [assets, setAssets] = useState<VerifiedAsset[]>([])
  const [uploading, setUploading] = useState(false)
  const [copy, setCopy] = useState('')
  const [statusMessage, setStatusMessage] = useState('')
  const activeProject = useProjectSessionStore((state) => state.project)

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
      if (!parsed.success) return
      const next = parsed.data

      // Load briefing & cover without silently mutating unrelated saved local projects
      const firstSlide = next.slide_structure[0]
      const coverTitle = typeof firstSlide?.title === 'string' && firstSlide.title.trim() ? firstSlide.title : next.hook
      const coverSubtitle = typeof firstSlide?.body === 'string' && firstSlide.body.trim() ? firstSlide.body : next.thesis
      const fallbackTemplate = next.format.includes('stor') ? 'st-headline' : next.format.includes('feed') ? 'fd-headline' : 'cr-cover'
      useEditorStore.getState().selectTemplate(next.template_recommendation ?? fallbackTemplate)
      useEditorStore.getState().replaceElements({
        eyebrow: next.topic,
        title: coverTitle,
        subtitle: coverSubtitle,
        body: next.copy,
        cta: next.cta ?? '',
      })
      sessionStorage.setItem('creative-bridge:last-payload', JSON.stringify(next))
      setPayload(next)
      setCopy(next.copy)
      setStatusMessage(`Briefing carregado (rev ${next.revision ?? 1}, ${next.slide_structure.length} slide(s)).`)

      if (event.source instanceof Window) {
        event.source.postMessage(
          { type: 'editor-prefill-received', correlationId: next.correlation_id, revision: next.revision ?? 1 },
          { targetOrigin: event.origin },
        )
      }
    }
    window.addEventListener('message', receive)
    window.opener?.postMessage({ type: 'design-system-ready' }, window.location.origin)
    return () => window.removeEventListener('message', receive)
  }, [])

  if (!payload || !window.opener) return null

  const projectId = activeProject?.id ?? payload.design_project_id ?? payload.correlation_id
  const apiBase = (import.meta.env.VITE_API_URL ?? '/api').replace(/\/+$/u, '')

  const handleUpload = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return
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
      const response = await fetch(`${apiBase}/creative-uploads`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ files: payloadFiles }),
      })
      const body = await response.json().catch(() => ({})) as { assets?: unknown; error?: string }
      if (!response.ok) throw new Error(body.error ?? 'Falha no upload verificado.')
      const parsedAssets = z.array(VerifiedAsset).parse(body.assets)
      setAssets((current) => [...current, ...parsedAssets])
      setStatusMessage(`${parsedAssets.length} arquivo(s) verificados no servidor.`)
    } catch (error) {
      setStatusMessage(`Falha no upload: ${error instanceof Error ? error.message : 'erro desconhecido'}.`)
    } finally {
      setUploading(false)
    }
  }

  const handleSendReturn = () => {
    if (assets.length === 0) return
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
      {payload.source_references.length > 0 && (
        <small>{payload.source_references.length} fonte(s) vinculada(s) · {payload.slide_structure.length} slide(s)</small>
      )}
      <label>
        Arquivos exportados (upload verificado, sem digitar referência)
        <input type="file" multiple accept="image/png,image/jpeg,image/webp" disabled={uploading} onChange={(event) => void handleUpload(event.target.files)} />
      </label>
      {assets.length > 0 && (
        <small>{assets.map((asset) => `#${asset.order} ${asset.filename} (${asset.width}x${asset.height}, ${(asset.sizeBytes / 1024).toFixed(0)} kB)`).join(' · ')}</small>
      )}
      <label>
        Legenda / copy final
        <textarea value={copy} onChange={(event) => setCopy(event.target.value)} rows={3} />
      </label>
      <button type="button" disabled={assets.length === 0 || uploading} onClick={handleSendReturn}>
        Enviar manifesto e copy
      </button>
      {statusMessage && <small role="status">{statusMessage}</small>}
    </aside>
  )
}
