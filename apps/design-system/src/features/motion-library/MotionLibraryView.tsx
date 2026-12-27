import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { API_BASE, ApiClientError, apiFetch } from '@/lib/api/client'
import { MotionPreview } from './MotionPreview'
import {
  isMediaRule, motionAspects, motionDefaults, motionPrompt, motionRelevance, validateMotion,
  type MotionAspect, type MotionCatalog, type MotionIndex, type MotionItem, type MotionSelection,
} from './contract'
import {
  downloadBlob, emptyDraft, exportMotionZip, readDraft, readMotionImport, saveDraft,
  serializeDraft, storeMotionFile, readMotionFile, type MotionDraft,
} from './draft'

const button = 'rounded-md border border-ui-border bg-ui-panel px-3 py-2 text-sm text-ui-text hover:bg-ui-panel2 focus-visible:outline-2 focus-visible:outline-brand-red disabled:opacity-50'
const primary = 'rounded-md bg-brand-red px-3 py-2 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-brand-red disabled:opacity-50'
const field = 'min-w-0 rounded-md border border-ui-border bg-ui-panel px-3 py-2 text-sm text-ui-text'
const base = '/biblioteca/motion'
type MotionFilter = 'q' | 'category' | 'source' | 'aspect' | 'renderer' | 'favorites' | 'sort' | 'level' | 'style' | 'license'

function Modal({ title, close, children }: { title: string; close: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  return <dialog ref={ref} aria-labelledby={titleId} onCancel={event => { event.preventDefault(); close() }}
    className="fixed inset-0 m-auto max-h-[90vh] w-[min(960px,95vw)] overflow-auto rounded-xl border border-ui-border bg-ui-panel p-4 text-ui-text shadow-xl">
    <div className="mb-4 flex items-center justify-between gap-3">
      <h2 id={titleId} className="text-xl font-semibold">{title}</h2><button className={button} onClick={close}>Fechar</button>
    </div>
    {children}
  </dialog>
}

function ItemEditor({ id, releaseId, initial, close, save, editing, validationError, previewEnabled }: {
  id: string; releaseId: string; initial?: Record<string, string | number>
  close: () => void; save: (item: MotionItem, params: Record<string, string | number>) => void; editing: boolean; validationError: string; previewEnabled: boolean
}) {
  const [item, setItem] = useState<MotionItem>()
  const [params, setParams] = useState<Record<string, string | number>>({})
  const [aspect, setAspect] = useState<MotionAspect>('9:16')
  const [error, setError] = useState('')
  const [pendingFiles, setPendingFiles] = useState(0)
  useEffect(() => {
    let active = true
    apiFetch<{ item: MotionItem }>(`/motion/catalog/${encodeURIComponent(id)}`).then(result => {
      if (!active) return
      setItem(result.item); setParams({ ...motionDefaults(result.item), ...initial })
    }).catch(e => { if (active) setError(String(e.message ?? e)) })
    return () => { active = false }
  }, [id, initial])
  const update = (key: string, value: string | number) => setParams(p => ({ ...p, [key]: value }))
  return <Modal title={item?.name ?? 'Recurso Motion'} close={close}>
    {error && <p role="alert">{error}</p>}
    {!item && !error && <p>Carregando recurso…</p>}
    {item && <div className="grid gap-5 md:grid-cols-2">
      {previewEnabled ? <div><label className="mb-2 flex items-center gap-2 text-sm">Proporção da prévia
        <select className={field} value={aspect} onChange={e => setAspect(e.target.value as MotionAspect)}>
          {motionAspects.filter(a => item.aspects.includes(a)).map(a => <option key={a}>{a}</option>)}
        </select></label><MotionPreview item={item} params={params} releaseId={releaseId} aspect={aspect} /></div> :
        <div className="space-y-2">{item.renderer !== 'ffmpeg' && <img alt={`Poster de ${item.name}`}
          className="aspect-[4/3] w-full rounded-lg bg-[#171717] object-contain" src={`/motion-assets/${releaseId}/${item.id}.webp`} />}
          <p className="text-sm text-ui-muted">A prévia aguarda a liberação da origem isolada.</p></div>}
      <div className="space-y-3">
        <p>{item.description}</p>
        <p className="text-sm text-ui-muted">{item.category} · {item.renderer} · {item.duration}s · {item.aspects.join(', ')}</p>
        <p className="text-sm text-ui-muted">Fonte: {item.source.label} · {item.source.license} · {item.source.revision}</p>
        {/^[\w.-]+\/[\w.-]+$/.test(item.source.repository) && /^[a-f0-9]{40}$/.test(item.source.revision) &&
          <a className="text-sm underline" href={`https://github.com/${item.source.repository}/tree/${item.source.revision}`} target="_blank" rel="noreferrer">Ver origem</a>}
        <a className="text-sm underline" href="/api/motion/credits" target="_blank" rel="noreferrer">Licenças e avisos</a>
        {item.scenes && <p className="text-sm text-ui-muted">{item.scenes.map(s => s.label).join(' / ')}</p>}
        {(item.parameters.narration || item.parameters.wordsFile) && <p className="text-sm text-ui-muted">
          Envie a narração já editada. Os tempos das palavras devem corresponder ao áudio final, após cortes e mudanças de velocidade.
        </p>}
        {Object.entries(item.parameters).map(([key, rule]) => <label key={key} className="flex flex-col gap-1 text-sm">
          <span>{rule.label}</span>
          {isMediaRule(rule) ? <input type="file" className={field}
            accept={rule.type === 'audio' ? 'audio/*' : rule.type === 'words' ? '.json' : rule.accept === 'image' ? 'image/png,image/jpeg,image/webp' : 'image/png,image/jpeg,image/webp,video/mp4,video/webm,video/quicktime'}
            onChange={event => {
              const file = event.target.files?.[0]
              if (file) {
                setPendingFiles(count => count + 1)
                void storeMotionFile(file).then(path => update(key, path))
                  .catch(e => setError(String(e.message ?? e)))
                  .finally(() => setPendingFiles(count => count - 1))
              }
            }} /> : rule.type === 'enum' ? <select className={field} value={params[key] ?? ''} onChange={e => update(key, e.target.value)}>
              {rule.options?.map(option => <option key={option}>{option}</option>)}
            </select> : rule.type === 'json' ? <textarea className={field} rows={5} value={params[key] ?? ''} onChange={e => update(key, e.target.value)} />
              : <input className={field} type={rule.type === 'number' ? 'number' : rule.type === 'color' ? 'color' : 'text'}
                min={rule.min} max={rule.max} step="any" maxLength={rule.maxLength} value={params[key] ?? ''}
                onChange={e => update(key, rule.type === 'number' ? e.target.valueAsNumber : e.target.value)} />}
          {isMediaRule(rule) && params[key] && <span className="break-all text-xs text-ui-muted">
            {params[key]} <button className="underline" onClick={() => update(key, '')}>Remover mídia</button>
          </span>}
        </label>)}
        <button className={primary} disabled={pendingFiles > 0} onClick={() => save(item, params)}>
          {pendingFiles ? 'Salvando mídia…' : editing ? 'Salvar ajustes' : 'Adicionar ao próximo vídeo'}
        </button>
        {validationError && <p role="alert">{validationError}</p>}
      </div>
    </div>}
  </Modal>
}

export function MotionLibraryView() {
  const { id } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const [query, setQuery] = useSearchParams()
  const [catalog, setCatalog] = useState<MotionIndex>()
  const [pilotRequired, setPilotRequired] = useState(false)
  const [pilotToken, setPilotToken] = useState('')
  const [accessAttempt, setAccessAttempt] = useState(0)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [draft, setDraft] = useState<MotionDraft>(readDraft)
  const [panel, setPanel] = useState(() => Boolean((location.state as { openMotionPanel?: boolean } | null)?.openMotionPanel))
  useEffect(() => {
    if ((location.state as { openMotionPanel?: boolean } | null)?.openMotionPanel) {
      navigate(location.pathname + location.search, { replace: true, state: null })
    }
  }, [location.state, location.pathname, location.search, navigate])
  const [limit, setLimit] = useState(48)
  const [details, setDetails] = useState<MotionCatalog>()
  const [fallback, setFallback] = useState('')
  const [renderEnabled, setRenderEnabled] = useState(false)
  const [previewEnabled, setPreviewEnabled] = useState(false)
  const [remotionEnabled, setRemotionEnabled] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [inventory, setInventory] = useState<{ source: string; upstreamId: string; reason: string; status: string }[]>()
  const submission = useRef<{ json: string; key: string; assets: Record<string, string> } | undefined>(undefined)
  const editing = (location.state as { instance?: string } | null)?.instance
  const initial = useMemo(() => draft.items.find(entry => entry.instance === editing)?.params, [draft, editing])
  useEffect(() => {
    let active = true
    apiFetch<MotionIndex>('/motion/catalog').then(value => { if (active) setCatalog(value) })
      .catch(e => { if (active) {
        if (e instanceof ApiClientError && e.status === 403) setPilotRequired(true)
        else setError(String(e.message ?? e))
      } })
    return () => { active = false }
  }, [accessAttempt])
  useEffect(() => {
    apiFetch<{ preview: boolean; render: boolean; remotion: boolean }>('/motion/capabilities')
      .then(result => { setPreviewEnabled(result.preview); setRenderEnabled(result.render); setRemotionEnabled(result.remotion) }).catch(() => undefined)
  }, [accessAttempt])
  useEffect(() => { try { saveDraft(draft) } catch { queueMicrotask(() => setError('O navegador bloqueou o salvamento do rascunho.')) } }, [draft])
  const change = (key: MotionFilter, value: string) => {
    const next = new URLSearchParams(query)
    if (value) next.set(key, value); else next.delete(key)
    setLimit(48); setQuery(next, { replace: true })
  }
  const [favorites, setFavorites] = useState<string[]>(() => {
    try { const value = JSON.parse(localStorage.getItem('rota-design-motion-favorites-v1') ?? '[]'); return Array.isArray(value) ? value : [] }
    catch { return [] }
  })
  const toggleFavorite = (itemId: string) => {
    const next = favorites.includes(itemId) ? favorites.filter(x => x !== itemId) : [...favorites, itemId]
    setFavorites(next)
    try { localStorage.setItem('rota-design-motion-favorites-v1', JSON.stringify(next)) } catch { setError('Não foi possível salvar os favoritos.') }
  }
  const filtered = useMemo(() => catalog?.items.filter(item => {
    return motionRelevance(item, query.get('q') ?? '') >= 0 &&
      (!query.get('category') || item.category === query.get('category')) &&
      (!query.get('source') || item.source.label === query.get('source')) &&
      (!query.get('aspect') || item.aspects.includes(query.get('aspect')!)) &&
      (!query.get('renderer') || item.renderer === query.get('renderer')) &&
      (!query.get('level') || item.level === query.get('level')) &&
      (!query.get('style') || item.style === query.get('style')) &&
      (!query.get('license') || item.source.license === query.get('license')) &&
      (!query.get('favorites') || favorites.includes(item.id))
  }).sort((a, b) => {
    const sort = query.get('sort')
    if (sort === 'nome') return a.name.localeCompare(b.name, 'pt-BR')
    if (sort === 'duracao') return a.duration - b.duration || a.name.localeCompare(b.name, 'pt-BR')
    const q = query.get('q') ?? ''
    return q ? motionRelevance(b, q) - motionRelevance(a, q) : 0
  }) ?? [], [catalog, query, favorites])
  // Full parameter schemas are fetched only for the selected resources.
  useEffect(() => {
    if (!catalog) return
    let active = true
    const ids = [...new Set(draft.items.map(entry => entry.id))]
    Promise.all(ids.map(itemId => apiFetch<{ item: MotionItem }>(`/motion/catalog/${encodeURIComponent(itemId)}`)))
      .then(items => {
        if (active) setDetails({ ...catalog, items: items.map(result => result.item) })
      }).catch(e => { if (active) setError(String(e.message ?? e)) })
    return () => { active = false }
  }, [catalog, draft.items])
  const selection = serializeDraft(draft, catalog?.version ?? '1.1.0')
  const errors = details ? validateMotion(selection, details) : ['Carregando recursos da seleção.']
  const open = (itemId: string, instance?: string) => navigate(`${base}/${encodeURIComponent(itemId)}?${query}`, { state: { instance } })
  const close = () => navigate(`${base}?${query}`, { replace: true })
  const save = (item: MotionItem, params: Record<string, string | number>) => {
    const version = catalog?.version ?? '1.1.0'
    const renderer = item.renderer === 'ffmpeg' ? draft.renderer : item.renderer
    const aspect = draft.aspect && item.aspects.includes(draft.aspect) ? draft.aspect : '9:16'
    const test: MotionSelection = { catalogVersion: version, aspect, renderer, items: [{ id: item.id, order: 1, params }] }
    const problems = validateMotion(test, { ...catalog!, items: [item] }).filter(e => e !== 'Inclua ao menos um recurso visual.')
    if (problems.length) { setError(problems.join(' ')); return }
    const nextDraft: MotionDraft = editing
      ? { ...draft, items: draft.items.map(entry => entry.instance === editing ? { ...entry, params } : entry) }
      : { aspect, renderer: draft.items.some(entry => catalog?.items.find(i => i.id === entry.id)?.renderer !== 'ffmpeg') ? draft.renderer : renderer,
        items: [...draft.items, { id: item.id, order: draft.items.length + 1, params, instance: crypto.randomUUID() }] }
    try { saveDraft(nextDraft) } catch { setError('O navegador bloqueou o salvamento do rascunho.'); return }
    setDraft(nextDraft)
    setError(''); setNotice(editing ? 'Ajustes salvos.' : 'Recurso adicionado ao próximo vídeo.')
    navigate(`${base}?${query}`, { replace: true, state: { openMotionPanel: true } })
    setPanel(true)
  }
  const move = (index: number, target: number) => setDraft(old => {
    if (target < 0 || target >= old.items.length) return old
    const items = [...old.items]; const [entry] = items.splice(index, 1)
    if (entry) items.splice(target, 0, entry)
    return { ...old, items }
  })
  const copy = async (provider: 'codex' | 'claude') => {
    const prompt = motionPrompt(provider, selection)
    try { await navigator.clipboard.writeText(prompt); setNotice('Pedido copiado.') }
    catch { setFallback(prompt); setNotice('Área de transferência bloqueada. Copie o texto abaixo.') }
  }
  const render = async () => {
    if (errors.length || !details || submitting) return
    setSubmitting(true)
    try {
      const json = JSON.stringify(selection)
      if (submission.current?.json !== json) submission.current = { json, key: crypto.randomUUID(), assets: {} }
      const assets = submission.current.assets
      for (const entry of selection.items) {
        const item = details.items.find(i => i.id === entry.id)!
        for (const [field, rule] of Object.entries(item.parameters)) {
          const path = entry.params[field]
          if (!isMediaRule(rule) || typeof path !== 'string' || !path || assets[path]) continue
          const blob = await readMotionFile(path)
          if (!blob) throw Error(`Mídia ausente neste navegador: ${path}`)
          const form = new FormData()
          form.append('file', blob, path.split('/').at(-1)!)
          const uploaded = await apiFetch<{ id: string }>('/motion/uploads', { method: 'POST', body: form })
          assets[path] = uploaded.id
        }
      }
      const body = JSON.stringify({ selection, assets })
      const job = await apiFetch<{ id: string }>('/motion/jobs', {
        method: 'POST', headers: { 'Idempotency-Key': submission.current.key }, body,
      })
      submission.current = undefined
      setNotice(`Job ${job.id} enviado. Consulte Renders de vídeo.`)
      setPanel(false)
    } catch (e) { setError(String(e instanceof Error ? e.message : e)) }
    finally { setSubmitting(false) }
  }
  const importFile = async (file: File) => {
    try {
      const imported = await readMotionImport(file)
      if (!imported || !Array.isArray(imported.items) || !catalog) throw Error('Seleção inválida.')
      const ids = [...new Set(imported.items.map(entry => entry.id))]
      const loaded = await Promise.all(ids.map(async itemId => {
        try { return await apiFetch<{ item: MotionItem }>(`/motion/catalog/${encodeURIComponent(itemId)}`) }
        catch { throw Error(`Recurso ${itemId} indisponível nesta publicação. Consulte a auditoria. O arquivo original foi preservado.`) }
      }))
      const full = { ...catalog, items: loaded.map(result => result.item) }
      if (imported.catalogVersion === '1.0.0') {
        imported.items = imported.items.map(entry => ({
          ...entry, params: { ...motionDefaults(full.items.find(item => item.id === entry.id)!), ...entry.params },
        }))
      }
      const issues = validateMotion(imported, full)
      if (issues.length) throw Error(issues.join(' '))
      setDraft({ renderer: imported.renderer, aspect: imported.aspect, items: imported.items.map(entry => ({ ...entry, instance: crypto.randomUUID() })) })
      setNotice('Seleção importada.'); setError('')
    } catch (e) { setError(String(e instanceof Error ? e.message : e)) }
  }
  if (!catalog) return <main className="flex-1 overflow-auto bg-ui-panel2 p-6 text-ui-text">
    <h1 className="mb-4 text-2xl font-semibold">Biblioteca Motion</h1>
    {pilotRequired ? <form className="max-w-md space-y-3" onSubmit={event => {
      event.preventDefault()
      void apiFetch('/motion/pilot', { method: 'POST', body: JSON.stringify({ token: pilotToken }) }).then(() => {
        setPilotToken(''); setPilotRequired(false); setError(''); setAccessAttempt(n => n + 1)
      }).catch(e => { setPilotToken(''); setError(String(e.message ?? e)) })
    }}>
      <p>Informe seu código de acesso piloto.</p>
      <label className="flex flex-col gap-1">Código de acesso
        <input className={field} type="password" autoComplete="current-password" required value={pilotToken} onChange={e => setPilotToken(e.target.value)} />
      </label>
      <button className={primary} type="submit">Acessar Biblioteca Motion</button>
    </form> : <p>{error ? 'Não foi possível carregar a biblioteca.' : 'Carregando biblioteca…'}</p>}
    {error && <p role="alert" className="mt-3">{error}</p>}
    <Link className="mt-4 inline-block underline" to="/criar">Voltar ao editor</Link>
  </main>
  return <main className="flex-1 overflow-auto bg-ui-panel2 text-ui-text">
    <div className="mx-auto max-w-[1600px] space-y-5 p-4 lg:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div><Link className="text-sm text-ui-muted underline" to="/criar">Voltar ao editor</Link>
          <h1 className="mt-2 text-3xl font-semibold">Biblioteca Motion</h1>
          <p className="text-sm text-ui-muted">Recursos de vídeo, prévias e composições do Motion Studio.</p></div>
        <div className="flex flex-wrap gap-2">
          <a className={button} href={`${API_BASE}/motion/publication`} target="_blank" rel="noreferrer">Auditoria de publicação</a>
          <button className={button} onClick={() => {
            apiFetch<{ items: NonNullable<typeof inventory> }>('/motion/inventory').then(r => setInventory(r.items))
              .catch(e => setError(String(e.message ?? e)))
          }}>Inventário de pendências</button>
          <Link className={button} to="/renders/video">Renders de vídeo</Link>
          <button className={primary} onClick={() => setPanel(!panel)}>Próximo vídeo ({draft.items.length})</button>
        </div>
      </div>
      {error && !panel && !id && <p role="alert" className="rounded border border-brand-red p-3">{error} <button className="underline" onClick={() => setError('')}>Fechar</button></p>}
      {notice && <p role="status" className="text-sm">{notice} <button className="underline" onClick={() => setNotice('')}>Fechar</button></p>}
      {!catalog && !error && <p>Carregando catálogo…</p>}
      {catalog && <>
        <div className="flex flex-wrap gap-2">
          <input className={field + ' min-w-0 basis-full sm:basis-72 sm:grow'} placeholder="Buscar por nome, descrição ou tag" aria-label="Buscar recursos"
            value={query.get('q') ?? ''} onChange={e => change('q', e.target.value)} />
          {([
            ['category', 'Categoria', catalog.categories],
            ['source', 'Origem', [...new Set(catalog.items.map(item => item.source.label))]],
            ['aspect', 'Proporção', [...new Set(catalog.items.flatMap(item => item.aspects))]],
            ['renderer', 'Motor', ['hyperframes', 'remotion', 'ffmpeg']],
            ['level', 'Nível', [...new Set(catalog.items.flatMap(item => item.level ? [item.level] : []))]],
            ['style', 'Estilo', [...new Set(catalog.items.flatMap(item => item.style ? [item.style] : []))]],
            ['license', 'Licença', [...new Set(catalog.items.flatMap(item => item.source.license ? [item.source.license] : []))]],
          ] as [MotionFilter, string, string[]][]).map(([key, label, options]) =>
            <select key={key} aria-label={label} className={field} value={query.get(key) ?? ''} onChange={e => change(key, e.target.value)}>
              <option value="">{label}: todas</option>{options.map(value => <option key={value}>{value}</option>)}
            </select>)}
          <button className={button} aria-pressed={Boolean(query.get('favorites'))} onClick={() => change('favorites', query.get('favorites') ? '' : '1')}>Favoritos</button>
          <select aria-label="Ordenação" className={field} value={query.get('sort') ?? ''} onChange={e => change('sort', e.target.value)}>
            <option value="">Ordem do catálogo</option><option value="nome">Nome</option><option value="duracao">Duração</option>
          </select>
        </div>
        <p className="text-sm text-ui-muted">{filtered.length} de {catalog.items.length} recursos</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-6">
          {filtered.slice(0, limit).map(item => <article key={item.id} className="overflow-hidden rounded-lg border border-ui-border bg-ui-panel">
            <button className="block w-full" onClick={() => open(item.id)} aria-label={`Abrir ${item.name}`}>
              {item.posterFile ? <img loading="lazy" decoding="async" className="aspect-[4/3] w-full bg-[#171717] object-contain"
                src={`/motion-assets/${catalog.releaseId}/${item.id}.webp`} alt="" />
                : <span className="grid aspect-[4/3] place-items-center bg-[#171717] text-sm text-white">{item.renderer === 'ffmpeg' ? 'Áudio' : 'Abrir prévia'}</span>}
            </button>
            <div className="space-y-1 p-3">
              <p className="font-medium">{item.name}</p>
              <p className="text-xs text-ui-muted">{item.category} · {item.duration}s</p>
              <button className="text-xs underline" aria-pressed={favorites.includes(item.id)} onClick={() => toggleFavorite(item.id)}>
                {favorites.includes(item.id) ? 'Remover favorito' : 'Favoritar'}
              </button>
            </div>
          </article>)}
        </div>
        {filtered.length === 0 && <p>Nenhum recurso corresponde aos filtros.</p>}
        {limit < filtered.length && <button className={button} onClick={() => setLimit(n => n + 48)}>Carregar mais</button>}
      </>}
    </div>
    {id && catalog && <ItemEditor key={id + (editing ?? '')} id={id} releaseId={catalog.releaseId} initial={initial}
      close={close} save={save} editing={Boolean(editing)} validationError={error} previewEnabled={previewEnabled} />}
    {panel && catalog && <Modal title="Próximo vídeo" close={() => setPanel(false)}>
      <div className="space-y-3">
        {error && <p role="alert">{error}</p>}
        <label className="flex flex-wrap items-center gap-2 text-sm">Preset
          <select className={field} value="" onChange={event => {
            const preset = catalog.presets.find(p => p.id === event.target.value)
            if (preset) setDraft({ renderer: preset.renderer, aspect: preset.aspect, items: preset.items.map(entry => ({ ...entry, instance: crypto.randomUUID() })) })
          }}><option value="">Escolher preset</option>{catalog.presets.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        </label>
        <label className="flex flex-wrap items-center gap-2 text-sm">Proporção do vídeo
          <select className={field} value={draft.aspect ?? '9:16'} onChange={e => setDraft(old => ({ ...old, aspect: e.target.value as MotionAspect }))}>
            {motionAspects.map(a => <option key={a} disabled={draft.items.some(entry => !catalog.items.find(i => i.id === entry.id)?.aspects.includes(a))}>{a}</option>)}
          </select>
        </label>
        {draft.items.map((entry, index) => <div key={entry.instance} draggable
          onDragStart={e => e.dataTransfer.setData('text/plain', String(index))}
          onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); move(Number(e.dataTransfer.getData('text/plain')), index) }}
          className="flex flex-wrap items-center gap-2 rounded border border-ui-border p-2">
          <span className="basis-full sm:basis-auto sm:flex-1">{index + 1}. {catalog.items.find(item => item.id === entry.id)?.name ?? entry.id}</span>
          <button className={button} disabled={!index} onClick={() => move(index, index - 1)}>Subir</button>
          <button className={button} disabled={index === draft.items.length - 1} onClick={() => move(index, index + 1)}>Descer</button>
          <button className={button} onClick={() => open(entry.id, entry.instance)}>Editar</button>
          <button className={button} onClick={() => setDraft(old => ({ ...old, items: [...old.items, { ...entry, instance: crypto.randomUUID() }] }))}>Duplicar</button>
          <button className={button} onClick={() => setDraft(old => ({ ...old, items: old.items.filter(x => x.instance !== entry.instance) }))}>Remover</button>
        </div>)}
        {errors.length > 0 && <ul className="list-disc pl-5 text-sm" role="status">{errors.map((e, i) => <li key={i}>{e}</li>)}</ul>}
        <div className="flex flex-wrap gap-2">
          <button className={primary} disabled={errors.length > 0} onClick={() => void copy('codex')}>Copiar pedido para o Codex</button>
          <button className={primary} disabled={errors.length > 0} onClick={() => void copy('claude')}>Copiar pedido para o Claude</button>
          <button className={button} disabled={errors.length > 0} onClick={() => downloadBlob(new Blob([JSON.stringify(selection, null, 2)], { type: 'application/json' }), 'proximo-video.json')}>Exportar seleção</button>
          <button className={button} disabled={errors.length > 0} onClick={() => void exportMotionZip(selection).catch(e => setError(String(e.message ?? e)))}>Exportar ZIP com mídia</button>
          <button className={primary} disabled={errors.length > 0 || !renderEnabled || submitting ||
            (draft.renderer === 'remotion' && !remotionEnabled)} onClick={() => void render()}>
            {submitting ? 'Enviando…' : 'Renderizar MP4'}
          </button>
          <label className={button}>Importar JSON ou ZIP<input type="file" accept=".json,.zip" className="sr-only"
            onChange={e => { const file = e.target.files?.[0]; if (file) void importFile(file); e.target.value = '' }} /></label>
          <button className={button} onClick={() => { setDraft(emptyDraft()); setFallback('') }}>Limpar seleção</button>
        </div>
        {!renderEnabled && <p className="text-sm text-ui-muted">Render online aguardando liberação operacional.</p>}
        {draft.renderer === 'remotion' && !remotionEnabled && <p className="text-sm text-ui-muted">A execução Remotion aguarda confirmação de licença.</p>}
        {fallback && <textarea aria-label="Pedido para copiar" readOnly className={field + ' w-full'} rows={8} value={fallback} onFocus={e => e.target.select()} />}
      </div>
    </Modal>}
    {inventory && <Modal title="Inventário de pendências" close={() => setInventory(undefined)}>
      <div className="max-h-[60vh] space-y-2 overflow-auto">
        {inventory.map((item, index) => <div key={index} className="border-b border-ui-border py-2 text-sm">
          <strong>{item.upstreamId}</strong> · {item.source} · {item.status}
          <p className="text-ui-muted">{item.reason}</p>
        </div>)}
      </div>
    </Modal>}
  </main>
}
