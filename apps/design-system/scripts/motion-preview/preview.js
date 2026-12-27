/* Runs only on the isolated preview origin. */
(() => {
  const allowed = new Set(['https://design.rotadeataque.com.br', 'http://localhost:5173'])
  const frame = document.getElementById('frame')
  const fit = () => frame.style.setProperty('--scale', Math.min(innerWidth / 1080, innerHeight / 1920))
  fit()
  addEventListener('resize', fit)
  let session, origin, timeline
  const urls = []
  const reply = (type, extra = {}) => parent.postMessage({ type, session, ...extra }, origin)
  const catalog = fetch('catalog.json').then(r => {
    if (!r.ok) throw Error('Catálogo indisponível')
    return r.json()
  })
  addEventListener('message', async event => {
    if (event.source !== parent || !allowed.has(event.origin) || !event.data || typeof event.data !== 'object') return
    const data = event.data
    if (data.type === 'init' && typeof data.session === 'string' && typeof data.id === 'string') {
      session = data.session
      origin = event.origin
      try {
        const item = (await catalog).items.find(i => i.id === data.id)
        if (!item || item.renderer === 'ffmpeg') throw Error('Recurso inválido')
        timeline?.kill()
        frame.replaceChildren()
        urls.splice(0).forEach(url => URL.revokeObjectURL(url))
        const params = Object.fromEntries(Object.entries(item.parameters).map(([k, r]) => [k, r.default]))
        for (const [key, rule] of Object.entries(item.parameters)) {
          const value = data.params?.[key]
          if (value === undefined) continue
          if (['media','audio','words'].includes(rule.type)) {
            if (value instanceof Blob) {
              const url = URL.createObjectURL(value)
              urls.push(url)
              const ext = value instanceof File ? value.name.split('.').at(-1)?.toLowerCase() : ''
              params[key] = ext && /^(mp4|mov|webm)$/.test(ext) ? `${url}#media.${ext}` : url
            }
          } else if (rule.type === 'number' && Number.isFinite(value) && value >= rule.min && value <= rule.max) params[key] = value
          else if (rule.type === 'color' && /^#[a-f0-9]{6}$/i.test(value)) params[key] = value
          else if (rule.type === 'enum' && rule.options.includes(value)) params[key] = value
          else if (['string','json'].includes(rule.type) && typeof value === 'string' && value.length <= (rule.maxLength || 40000)) {
            if (rule.type === 'json') {
              const safe = obj => typeof obj === 'string'
                ? !/[<>]/.test(obj.replace(/<br\s*\/?\s*>/gi, '')) && !/(?:javascript:|data:|https?:|url\s*\()/i.test(obj)
                : Array.isArray(obj) ? obj.every(safe) : obj && typeof obj === 'object'
                  ? Object.entries(obj).every(([k, v]) => !['__proto__','prototype','constructor'].includes(k) && safe(v)) : true
              try { const obj = JSON.parse(value); if (!obj || Array.isArray(obj) || !safe(obj)) continue } catch { continue }
            }
            params[key] = value
          }
        }
        timeline = RotaScene.create(frame, item, params)
        frame.style.visibility = 'visible'
        let lastUpdate = 0
        timeline.eventCallback('onUpdate', () => {
          const now = Date.now()
          if (now - lastUpdate > 100) { lastUpdate = now; reply('time', { time: timeline.time() }) }
        })
        timeline.pause(params.duration * 0.7)
        reply('ready', { duration: params.duration, scenes: item.scenes?.map(s => s.duration) || [] })
      } catch { reply('error') }
    } else if (event.origin === origin && data.session === session && timeline) {
      if (data.type === 'play') timeline.play(0)
      if (data.type === 'pause') timeline.pause()
      if (data.type === 'seek' && Number.isFinite(data.time)) timeline.pause(Math.max(0, Math.min(timeline.duration(), data.time)))
    }
  })
})()
