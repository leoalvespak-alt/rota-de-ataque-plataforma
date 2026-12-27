/* Composições originais. A linha do tempo é determinística e pode ser buscada por quadro. */
window.RotaExpansion = (() => {
  const make = (parent, tag, cls, text) => {
    const node = document.createElement(tag)
    node.className = cls
    if (text !== undefined) node.textContent = text
    parent.append(node)
    return node
  }
  const svg = (parent, tag, attrs) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag)
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value)
    parent.append(node)
    return node
  }
  const isVideo = src => /\.(mp4|mov|webm)(?:$|[?#])/i.test(src || '')
  function signature(root, family, variant) {
    const layer = svg(root, 'svg', {viewBox:'0 0 1080 1920', preserveAspectRatio:'xMidYMid slice', class:'exp-signature', 'aria-hidden':'true'})
    const line = (d, width=4) => svg(layer,'path',{d,fill:'none',stroke:'var(--exp-accent)','stroke-width':width})
    const circle = (x,y,r) => svg(layer,'circle',{cx:x,cy:y,r,fill:'none',stroke:'var(--exp-accent)','stroke-width':4})
    const rect = (x,y,w,h) => svg(layer,'rect',{x,y,width:w,height:h,fill:'none',stroke:'var(--exp-accent)','stroke-width':4})
    switch (family) {
      case 'news': for(let i=0;i<8;i++) line(`M0 ${220+i*22}H${380-i*24}`,5); line('M0 1590H1080 M0 1610H1080',8); break
      case 'lesson': case 'mapping': for(let x=720;x<=1080;x+=90) line(`M${x} 0V480`); for(let y=30;y<=480;y+=90) line(`M690 ${y}H1080`); circle(920,1730,140); circle(920,1730,90); break
      case 'study': case 'tutorial': line('M80 330V1550H280',8); for(let y=400;y<1500;y+=110) line(`M80 ${y}h35`); rect(810,1610,180,125); break
      case 'story': case 'interview': rect(65,180,950,1540); for(let i=0;i<7;i++){rect(30,260+i*190,22,65);rect(1028,260+i*190,22,65)} break
      case 'humor': line('M0 330L250 250 180 360 340 310 M1080 1590L810 1680 880 1560 725 1610',8); circle(910,310,75); break
      case 'promotion': line('M0 450L1080 140 M0 480L1080 170 M0 1690L1080 1380',10); break
      case 'feature': line('M710 220H1020V530 M60 1430V1720H370',8); rect(750,265,220,190); break
      case 'compare': case 'metrics': for(let i=0;i<5;i++) rect(780+i*50,1720-i*55,30,140+i*55); line('M60 350H400 M60 385H270',8); break
      case 'question': rect(75,220,930,1500); for(let y=390;y<1600;y+=250) circle(100,y,20); break
      default: line('M0 300H1080')
    }
    layer.style.opacity = String(.18 + (variant%3)*.025)
  }
  function attachMedia(parent, src, tl, start, end) {
    if (!src || typeof src !== 'string') return false
    const media = make(parent, isVideo(src) ? 'video' : 'img', 'exp-image')
    media.src = src
    if (media.tagName === 'VIDEO') {
      media.muted = true; media.playsInline = true; media.preload = 'auto'
      const clock = {time:0}
      tl.to(clock, {time:1, duration:Math.max(.01,end-start), ease:'none', onUpdate:() => {
        const time = Math.max(0,tl.time()-start)
        if (Number.isFinite(media.duration) && Math.abs(media.currentTime-time%media.duration) > .04) media.currentTime=time%media.duration
      }},start)
    }
    return true
  }
  function diagram(parent, layout, p, tl, start, end) {
    const art = make(parent, 'div', `exp-art exp-art-${layout}`)
    if (layout === 'screen' || layout === 'archive') {
      const src = layout === 'screen' ? p.screenMedia : p.detailMedia
      if (!attachMedia(art, src || p.media, tl, start, end)) {
        const sheet = make(art, 'div', 'exp-screen')
        make(sheet, 'div', 'exp-screen-bar', layout === 'screen' ? 'TELA DE EXEMPLO' : 'ARQUIVO DE REFERÊNCIA')
        for (let i = 0; i < 3; i++) make(sheet, 'div', 'exp-line')
      }
    } else if (layout === 'document') {
      const paper = make(art, 'div', 'exp-paper')
      if (!attachMedia(paper, p.documentMedia || p.media, tl, start, end)) {
        make(paper, 'div', 'exp-paper-head', 'DOCUMENTO DE EXEMPLO')
        for (let i = 0; i < 4; i++) make(paper, 'div', i === 2 ? 'exp-line exp-highlight' : 'exp-line')
      }
    } else if (layout === 'chart' || layout === 'table') {
      const values = [p.firstValue, p.secondValue, p.thirdValue].map(Number)
      const labels = [p.valueLabel1, p.valueLabel2, p.valueLabel3]
      const max = Math.max(1, ...values)
      values.forEach((value, i) => {
        const row = make(art, 'div', 'exp-chart-row')
        make(row, 'span', 'exp-chart-label', labels[i])
        const track = make(row, 'div', 'exp-track')
        const bar = make(track, 'i', 'exp-bar')
        bar.style.width = `${Math.max(0, value) / max * 100}%`
        make(row, 'b', 'exp-value', String(value))
        tl.fromTo(bar, {scaleX:0}, {scaleX:1, duration:.55, ease:'power2.out'}, start + .15 + i * .12)
      })
    } else if (layout === 'timeline' || layout === 'steps') {
      const list = make(art, 'ol', 'exp-steps')
      ;[p.valueLabel1, p.valueLabel2, p.valueLabel3].forEach((label, i) => {
        const row = make(list, 'li', 'exp-step')
        make(row, 'b', 'exp-step-no', `0${i+1}`); make(row, 'span', '', label)
        tl.fromTo(row, {opacity:0, x:-35}, {opacity:1, x:0, duration:.4}, start + .12 + i * .17)
      })
    } else if (layout === 'comparison' || layout === 'comic') {
      const cells = make(art, 'div', 'exp-pair')
      ;[p.valueLabel1, p.valueLabel2].forEach((label, i) => {
        const cell = make(cells, 'div', 'exp-cell')
        make(cell, 'small', '', i ? 'B' : 'A'); make(cell, 'strong', '', label)
        tl.fromTo(cell, {opacity:0, y:35}, {opacity:1, y:0, duration:.42}, start + .12 + i * .19)
      })
    } else if (layout === 'diagram' || layout === 'equation') {
      const graph = svg(art, 'svg', {viewBox:'0 0 600 230', role:'img', 'aria-label':'Relação entre três etapas'})
      svg(graph, 'path', {d:'M90 115H510', stroke:'currentColor', 'stroke-width':3, fill:'none'})
      ;[90,300,510].forEach((x, i) => {
        svg(graph, 'circle', {cx:x, cy:115, r:32, fill:'var(--exp-accent)'})
        const label = svg(graph, 'text', {x, y:185, 'text-anchor':'middle', fill:'currentColor', 'font-size':20})
        label.textContent = [p.valueLabel1,p.valueLabel2,p.valueLabel3][i]
      })
    } else if (layout === 'quote') {
      make(art, 'div', 'exp-quote', '“')
    } else if (layout === 'headline' || layout === 'closing') {
      const band = make(art, 'div', 'exp-hero-band')
      make(band, 'span', 'exp-hero-mark', layout === 'headline' ? 'ABERTURA' : 'ENCERRAMENTO')
      make(band, 'span', 'exp-hero-ticks', 'Ⅰ Ⅱ Ⅲ Ⅳ')
      tl.fromTo(band, {scaleX:0}, {scaleX:1,duration:.5,ease:'power2.out'},start+.15)
    } else {
      const line = make(art, 'div', 'exp-rule')
      tl.fromTo(line, {scaleX:0}, {scaleX:1, duration:.55, ease:'power2.out'}, start + .1)
    }
  }
  function create(host, item, p) {
    const tl = gsap.timeline({paused:true})
    const root = make(host, 'div', 'exp-film')
    root.classList.add(`exp-family-${item.family}`, `exp-variant-${item.variant ?? 0}`)
    for (const [key, value] of [['accent',p.accent],['bg',p.background],['fg',p.foreground]]) root.style.setProperty(`--exp-${key}`, value)
    root.classList.add(`exp-aspect-${(window.ROTA_ASPECT || '9:16').replace(':','-')}`)
    signature(root,item.family,item.variant ?? 0)
    const header = make(root, 'header', 'exp-header')
    make(header, 'span', 'exp-brand', 'ROTA DE ATAQUE')
    make(header, 'span', 'exp-format', item.format)
    make(root, 'div', 'exp-demo', p.demo)
    const meter = make(root, 'div', 'exp-meter')
    const progress = make(meter, 'i', '')
    tl.fromTo(progress, {scaleX:0}, {scaleX:1, duration:p.duration, ease:'none'}, 0)
    const total = item.scenes.reduce((sum, scene) => sum + scene.duration, 0)
    const captions = make(root, 'div', 'exp-captions')
    let start = 0
    item.scenes.forEach((scene, index) => {
      const end = index === item.scenes.length - 1 ? p.duration : start + p.duration * scene.duration / total
      const pane = make(root, 'section', `exp-pane exp-layout-${scene.layout}`)
      const content = make(pane, 'div', 'exp-content')
      make(content, 'div', 'exp-kicker', `${String(index+1).padStart(2,'0')} / ${String(item.scenes.length).padStart(2,'0')} · ${scene.label}`)
      const title = make(content, 'h1', 'exp-title', p[scene.title])
      make(content, 'p', 'exp-body', p[scene.body])
      diagram(content, scene.layout, p, tl, start, end)
      if (p.media && !['screen','archive','document'].includes(scene.layout)) {
        const media = make(content, 'div', 'exp-art exp-user-media')
        attachMedia(media, p.media, tl, start, end)
      }
      if (p.subjectMedia && index === 0) attachMedia(content, p.subjectMedia, tl, start, end)
      if (!p.words && !p.narration && !p.media) {
        const caption = make(captions, 'span', 'exp-caption', p[scene.caption])
        tl.set(caption, {opacity:1}, start+.15); tl.set(caption, {opacity:0}, end)
      }
      tl.set(pane, {visibility:'visible', opacity:1}, start)
      tl.fromTo(title, {y:32, opacity:0}, {y:0, opacity:1, duration:Math.min(.45,(end-start)/4), ease:'power3.out'}, start + .05)
      tl.set(pane, {visibility:'hidden', opacity:0}, end)
      start = end
    })
    for (const word of p.words || []) {
      const node = make(captions, 'span', 'exp-caption', word.text)
      tl.set(node, {opacity:1}, word.start); tl.set(node, {opacity:0}, word.end)
    }
    const footage = host.querySelector('.footage')
    if (footage) tl.set(footage, {opacity:0}, 0)
    return tl
  }
  return {create}
})()
