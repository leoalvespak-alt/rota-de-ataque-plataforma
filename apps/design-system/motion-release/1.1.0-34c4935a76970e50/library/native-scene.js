/* O iframe nativo recebe apenas comandos da janela e da sessão que o abriu. */
window.RotaNative = (() => {
  function create(host, item, params) {
    const timeline = gsap.timeline({ paused: true })
    const frame = document.createElement('iframe')
    const [width, height] = item.nativeSize
    const scale = Math.min(1080 / width, 1920 / height)
    const session = crypto.randomUUID()
    frame.title = item.name
    frame.style.cssText = `position:absolute;border:0;width:${width}px;height:${height}px;left:50%;top:50%;transform:translate(-50%,-50%) scale(${scale});transform-origin:center;pointer-events:none;background:#171717`
    const path = window.ROTA_RENDER_PROJECT ? item.previewFile : item.previewFile.replace(/^library\//, '')
    const url = new URL(path, location.href)
    url.searchParams.set('config', params.nativeConfig || '{}')
    url.searchParams.set('id', item.id)
    url.searchParams.set('session', session)
    frame.src = url.href
    host.style.background = '#171717'
    host.append(frame)
    const clock = { time: 0 }
    const seek = () => frame.contentWindow?.postMessage({
      type: 'rota-seek', id: item.id, session, time: Math.min(item.duration, clock.time * item.duration / params.duration),
    }, location.origin)
    frame.addEventListener('load', seek)
    timeline.to(clock, { time: params.duration, duration: params.duration, ease: 'none', onUpdate: seek }, 0)
    return timeline
  }
  return { create }
})()
