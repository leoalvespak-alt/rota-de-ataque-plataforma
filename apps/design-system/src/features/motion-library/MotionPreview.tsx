import { useEffect, useRef, useState } from 'react'
import { isMediaRule, type MotionAspect, type MotionItem } from './contract'
import { readMotionFile } from './draft'

const previewOrigin = (import.meta.env.VITE_MOTION_PREVIEW_ORIGIN ?? 'https://motion-preview.rotadeataque.com.br').replace(/\/$/, '')

export function MotionPreview({ item, params, releaseId, aspect = '9:16' }: {
  item: MotionItem; params: Record<string, string | number>; releaseId: string; aspect?: MotionAspect
}) {
  const frame = useRef<HTMLIFrameElement>(null)
  const session = useRef(crypto.randomUUID())
  const [loaded, setLoaded] = useState(false)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [duration, setDuration] = useState(item.duration)
  const [scenes, setScenes] = useState<number[]>([])
  const [time, setTime] = useState(0)
  const audio = useRef<HTMLAudioElement>(null)
  const safeOrigin = /^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(previewOrigin) && previewOrigin !== window.location.origin
  const send = (type: string, extra = {}) => frame.current?.contentWindow?.postMessage({ type, session: session.current, ...extra }, previewOrigin)
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== previewOrigin || event.source !== frame.current?.contentWindow || event.data?.session !== session.current) return
      if (event.data.type === 'ready') {
        setReady(true); setFailed(false); setDuration(event.data.duration); setScenes(event.data.scenes ?? [])
      }
      if (event.data.type === 'error') { setFailed(true); setReady(false) }
      if (event.data.type === 'time' && Number.isFinite(event.data.time)) setTime(event.data.time)
    }
    window.addEventListener('message', receive)
    return () => window.removeEventListener('message', receive)
  }, [])
  useEffect(() => {
    if (!loaded || ready || item.renderer === 'ffmpeg') return
    const timer = window.setTimeout(() => setFailed(true), 15000)
    return () => window.clearTimeout(timer)
  }, [loaded, ready, item.renderer, params])
  useEffect(() => {
    if (!loaded || !safeOrigin || item.renderer === 'ffmpeg') return
    let active = true
    const resolveParams = async () => {
      await Promise.resolve()
      if (!active) return
      setReady(false)
      const values: Record<string, string | number | Blob> = { ...params }
      for (const [key, rule] of Object.entries(item.parameters)) {
        if (!isMediaRule(rule) || !values[key] || typeof values[key] !== 'string') continue
        const blob = await readMotionFile(values[key] as string)
        if (blob) values[key] = blob
        else values[key] = ''
      }
      if (active) send('init', { id: item.id, params: values, aspect })
    }
    void resolveParams().catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [loaded, safeOrigin, item, params, aspect])
  if (item.renderer === 'ffmpeg') return <div className="space-y-2">
    <audio ref={audio} controls preload="none" src={safeOrigin ? `${previewOrigin}/motion-runtime/${releaseId}/${item.source.file.split('/').map(encodeURIComponent).join('/')}` : undefined} />
    {!safeOrigin && <p>Origem de prévia indisponível.</p>}
  </div>
  if (!safeOrigin) return <p>Configure uma origem isolada para reproduzir a prévia.</p>
  return <div className="space-y-3">
    <iframe ref={frame} title={`Prévia de ${item.name}`} sandbox="allow-scripts allow-same-origin"
      src={`${previewOrigin}/motion-runtime/${releaseId}/library/preview-online.html`}
      onLoad={() => setLoaded(true)} onError={() => setFailed(true)}
      style={{ aspectRatio: aspect.replace(':', ' / ') }}
      className="mx-auto block max-h-[48vh] w-full rounded-lg border border-ui-border bg-[#171717]" />
    {failed && <div><p role="alert">A prévia não pôde ser carregada. Você ainda pode adicionar o recurso à seleção.</p>
      <img alt={`Poster de ${item.name}`} className="aspect-[4/3] w-full object-contain"
        src={`/motion-assets/${releaseId}/${item.id}.webp`} /></div>}
    <div className="flex flex-wrap items-center gap-2">
      <button disabled={!ready} onClick={() => send('play')} className="rounded border border-ui-border px-3 py-1">Reproduzir</button>
      <button disabled={!ready} onClick={() => send('pause')} className="rounded border border-ui-border px-3 py-1">Pausar</button>
      <input aria-label="Tempo da prévia" type="range" min={0} max={duration} step={0.1} value={time} disabled={!ready}
        onChange={event => { const value = Number(event.target.value); setTime(value); send('seek', { time: value }) }} />
    </div>
    {scenes.length > 0 && <div className="flex flex-wrap gap-2">{scenes.map((_, index) =>
      <button key={index} className="rounded border border-ui-border px-2 py-1" onClick={() => {
        const sum = scenes.reduce((a, b) => a + b, 0)
        const value = scenes.slice(0, index).reduce((a, b) => a + b, 0) / sum * duration
        setTime(value); send('seek', { time: value })
      }}>Cena {index + 1}</button>,
    )}</div>}
  </div>
}
