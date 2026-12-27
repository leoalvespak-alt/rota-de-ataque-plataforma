import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, linkSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import { writeAdaptedPreviews } from './legacy-review.mjs'

const hash = value => createHash('sha256').update(value).digest('hex')
const normalized = path => Buffer.from(readFileSync(path,'utf8').replace(/\r\n/g,'\n'))
const json = value => JSON.stringify(value) + '\n'
const groups = {
  news: ['Notícias', 'dark', ['headline','document','timeline','closing'], '#b92532', 'Fonte oficial • data • órgão'],
  lesson: ['Aulas', 'paper', ['diagram','document','equation','closing'], '#246c9c', 'Conceito • exemplo • aplicação'],
  study: ['Métodos de estudo', 'paper', ['timeline','comparison','steps','closing'], '#246e62', 'Rotina ilustrativa • ajuste à sua agenda'],
  story: ['Documentários', 'dark', ['archive','timeline','quote','closing'], '#d69b48', 'Relato fictício • substitua pela fonte autorizada'],
  humor: ['Humor', 'paper', ['comic','comparison','comic','closing'], '#a54172', 'Cena fictícia • preserve o tempo da piada'],
  promotion: ['Divulgação', 'dark', ['headline','screen','comparison','closing'], '#cf3c37', 'Demonstração • confira as condições vigentes'],
  feature: ['Funcionalidades', 'dark', ['screen','steps','screen','closing'], '#3f78c4', 'Interface de exemplo • use uma captura autorizada'],
  compare: ['Comparações', 'paper', ['comparison','table','comparison','closing'], '#287978', 'Mesma base de comparação • confira as fontes'],
  metrics: ['Métricas', 'dark', ['chart','table','chart','closing'], '#327caa', 'Dados fictícios • informe a base e o período'],
  tutorial: ['Tutoriais', 'paper', ['screen','steps','screen','closing'], '#486ca1', 'Interface de exemplo • confira cada passo'],
  mapping: ['Mapeamento', 'paper', ['diagram','table','chart','closing'], '#677e3e', 'Amostra fictícia • informe o universo analisado'],
  question: ['Questões', 'dark', ['document','steps','comparison','closing'], '#bd7132', 'Questão fictícia • confira o fundamento'],
  interview: ['Entrevistas', 'dark', ['archive','quote','document','closing'], '#ae6650', 'Relato fictício • use apenas falas autorizadas'],
}
const counts = { news:35, lesson:35, study:25, story:25, humor:25, promotion:25, feature:20, compare:20, metrics:20, tutorial:20, mapping:20, question:15, interview:15 }
const slug = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
export function createExpansion(app, baseCatalog, baseReleaseId) {
  const dir = join(app, 'motion-expansion')
  const text = normalized(join(dir, 'storyboards.txt'))
  const sourceSha = hash(text)
  const rendererSha = hash(Buffer.concat(['scene.js','scene.css'].map(p => normalized(join(dir, p)))))
  const seed = baseCatalog.items.find(i => i.kind === 'template')
  if (!seed) throw Error('Template base ausente.')
  const rows = []
  let group
  for (const line of text.toString('utf8').split(/\r?\n/)) {
    if (line.startsWith('## ')) { group = line.slice(3).trim(); continue }
    if (!line || line.startsWith('#')) continue
    const fields = line.split('|')
    if (!groups[group] || fields.length !== 5 || fields.some(v => !v.trim())) throw Error(`Roteiro inválido: ${line}`)
    rows.push({ group, title: fields[0], beats: fields.slice(1) })
  }
  for (const [key, count] of Object.entries(counts)) if (rows.filter(r => r.group === key).length !== count) throw Error(`Contagem inválida: ${key}`)
  const source = { label:'Rota Motion Studio', repository:'local', revision:'1.2.0', license:'MIT',
    file:'library/expansion-storyboards.txt', upstreamPath:'motion-expansion/storyboards.txt', sha256:sourceSha }
  const templates = rows.map(({group, title, beats}, n) => {
    const [label, style, layouts, accent, note] = groups[group]
    // A ordem dos planos alterna conforme o roteiro, com famílias visuais próprias.
    const params = structuredClone(seed.parameters)
    params.duration.default = group === 'lesson' || group === 'story' || group === 'interview' ? 24 : 16
    params.duration.min = 8; params.duration.max = 600
    params.accent.default = accent
    params.background.default = style === 'paper' ? '#f2eee3' : '#17212b'
    params.foreground.default = style === 'paper' ? '#20252a' : '#f4f0e7'
    params.demo.default = 'EXEMPLO FICTÍCIO · SUBSTITUA OS DADOS'
    for (let k = 1; k <= 3; k++) {
      params[`valueLabel${k}`] = {type:'string', label:`Rótulo ${k} do gráfico ou esquema`, default:beats[k-1].slice(0,45), maxLength:45}
    }
    for (const [key, value] of [['firstValue',42],['secondValue',31],['thirdValue',27]]) params[key].default = value
    const scenes = beats.map((beat, i) => {
      const k = i + 1
      params[`title${k}`].default = beat.slice(0,65)
      params[`body${k}`].default = `${title} · ${note}`.slice(0, 150)
      params[`caption${k}`].default = beat.slice(0, 110)
      return { id:`cena-${k}`, layout:layouts[i], label:beat, duration:4, title:`title${k}`, body:`body${k}`,
        caption:`caption${k}`, transition: i ? 'corte de continuidade' : 'abertura' }
    })
    return { id:`rota-estudio-${group}-${slug(title)}`, name:title, category:'Templates completos', kind:'template',
      renderer:'hyperframes', aspects:['9:16','16:9','4:5','1:1'], duration:params.duration.default, format:label, proposal:title, style,
      expansion:true, level:'L5', family:group, variant:n%4, fps:30, scenes, parameters:params, source,
      previewVerified:true,
      recommendedFor:[label], estimatedCost:'browser-30fps', deduplicationKey:hash(`${group}|${title}|${beats.join('|')}`),
      renderFile:'library/expansion-scene.js', previewFile:'library/preview.html',
      dependencies:['library/expansion-scene.css','library/scene.js','library/scene.css','library/brand/Rajdhani-Bold.ttf','library/brand/IBMPlexSans.ttf'],
      description:`${label} · roteiro ${n + 1}. ${beats.join(' → ')}.`, tags:[label,group,'roteiro','educação','Rota Motion Studio'] }
  })
  const scenes = templates.flatMap(t => [0, 1].map(index => {
    const scene = t.scenes[index]
    return { ...t, id:`${t.id}-cena-${index+1}`, name:`${t.name} · ${scene.label}`, category:'Cenas reutilizáveis', level:'L3',
      duration:8, parameters:{...t.parameters,duration:{...t.parameters.duration,default:8}}, scenes:[{ ...scene, duration:8 }], description:`Cena reutilizável de ${t.name}. ${scene.label}.` }
  }))
  const sequences = templates.slice(0, 250).map(t => ({ ...t, id:`${t.id}-sequencia`, name:`${t.name} · desenvolvimento`,
    category:'Sequências narrativas', level:'L4', duration:12, parameters:{...t.parameters,duration:{...t.parameters.duration,default:12}}, scenes:t.scenes.slice(1).map(s => ({...s})),
    description:`Sequência de desenvolvimento e fechamento de ${t.name}.` }))
  const additions = [...templates, ...scenes, ...sequences]
  const ids = [...baseCatalog.items, ...additions].map(i => i.id)
  if (new Set(ids).size !== ids.length) throw Error('IDs duplicados na expansão.')
  const legacyProof = join(dir,'legacy-validation.json')
  const verifiedLegacy = existsSync(legacyProof) ? new Set(JSON.parse(readFileSync(legacyProof,'utf8')).items.filter(i=>i.passed).map(i=>i.id)) : new Set()
  const audit = JSON.parse(readFileSync(join(app,'motion-publication-audit.json'),'utf8'))
  const allowed = new Set([...audit.items.filter(i=>i.decision==='allow').map(i=>i.id),...verifiedLegacy])
  const prior = baseCatalog.items.map(item => ({...item,publicationAllowed:allowed.has(item.id),
    ...(verifiedLegacy.has(item.id) ? {previewVerified:true} : {})}))
  const catalog = { ...baseCatalog, version:'1.2.0', items:[...prior, ...additions] }
  const catalogBytes = json(catalog)
  const catalogSha256 = hash(catalogBytes)
  const buildSha = hash(Buffer.concat(['build.mjs','legacy-review.mjs'].map(p=>normalized(join(dir,p)))))
  const releaseId = `1.2.0-${hash(json({baseReleaseId,catalogSha256,rendererSha,buildSha})).slice(0,16)}`
  return { releaseId, catalog, catalogBytes, catalogSha256, additions, sourceSha, rendererSha }
}

export function verifiedExpansion(app, expansion) {
  const proof = JSON.parse(readFileSync(join(app, 'motion-expansion/validation.json'), 'utf8'))
  if (proof.catalogSha256 !== expansion.catalogSha256 || proof.rendererSha !== expansion.rendererSha ||
      proof.passed !== expansion.additions.length || proof.failed !== 0) throw Error('Expansão sem validação correspondente.')
}

function linkTree(source, target) {
  mkdirSync(target, {recursive:true})
  for (const entry of readdirSync(source, {withFileTypes:true})) {
    const from = join(source, entry.name), to = join(target, entry.name)
    if (entry.isDirectory()) linkTree(from,to)
    else if (entry.isFile()) { try { linkSync(from,to) } catch { copyFileSync(from,to) } }
  }
}
function replaceFile(path, bytes) {
  if (existsSync(path)) unlinkSync(path)
  mkdirSync(dirname(path), {recursive:true}); writeFileSync(path, bytes)
}
export function stageExpansionBrowser(app, target) {
  for (const [from,to] of [['scene.js','expansion-scene.js'],['scene.css','expansion-scene.css']])
    replaceFile(join(target,'library',to), normalized(join(app,'motion-expansion',from)))
  const scenePath = join(target,'library/scene.js')
  const scene = readFileSync(scenePath,'utf8')
  if (!scene.includes('function create(host, item, p) {')) throw Error('Cena base incompatível.')
  replaceFile(scenePath, scene.replace('function create(host, item, p) {',
    'function create(host, item, p) {\n    if (item.expansion) return window.RotaExpansion.create(host, item, p);'))
  const cssPath=join(target,'library/scene.css')
  replaceFile(cssPath,readFileSync(cssPath,'utf8')+'\n.motion-scene:has(> .exp-film){width:100%;height:100%}\n')
  const previewPath = join(target,'library/preview-online.html')
  const preview = readFileSync(previewPath,'utf8')
  if (!preview.includes('<script src="scene.js"></script>')) throw Error('Prévia base incompatível.')
  replaceFile(previewPath, preview.replace('<script src="scene.js"></script>',
    '<link rel="stylesheet" href="expansion-scene.css"><script src="expansion-scene.js"></script><script src="scene.js"></script>'))
  const previewScript = join(target,'library/preview-online.js')
  let script = readFileSync(previewScript,'utf8').replace(/\r\n/g,'\n')
  const oldFit = "const fit = () => frame.style.setProperty('--scale', Math.min(innerWidth / 1080, innerHeight / 1920))"
  if (!script.includes(oldFit)) throw Error('Dimensionamento da prévia base incompatível.')
  script = script.replace(oldFit, `let dims = [1080,1920]
  const fit = () => { frame.style.width = dims[0]+'px'; frame.style.height = dims[1]+'px'; frame.style.setProperty('--scale', Math.min(innerWidth/dims[0],innerHeight/dims[1])) }`)
  script = script.replace('timeline?.kill()', `window.ROTA_ASPECT = item.aspects.includes(data.aspect) ? data.aspect : '9:16'
        dims = ({'9:16':[1080,1920],'16:9':[1920,1080],'4:5':[1080,1350],'1:1':[1080,1080]})[window.ROTA_ASPECT]; fit()
        timeline?.kill()`)
  script = script.replace('if (value instanceof Blob) {', `if (value instanceof Blob) {
              if (rule.type === 'words') { try { const words = JSON.parse(await value.text()); if (Array.isArray(words)) params.words = words } catch {} ; continue }`)
  replaceFile(previewScript, script)
}
export function stageExpansionRuntime(app, out, baseId, baseAudit) {
  const source = join(out, baseId)
  const baseCatalog = JSON.parse(readFileSync(join(source,'library/catalog.json'), 'utf8'))
  const exp = createExpansion(app, baseCatalog, baseId)
  verifiedExpansion(app, exp)
  const target = join(out, exp.releaseId)
  linkTree(source, target)
  writeAdaptedPreviews(target,baseCatalog,new Set(baseAudit.items.filter(i=>i.decision==='allow' && i.review).map(i=>i.id)))
  replaceFile(join(target,'library/catalog.json'), exp.catalogBytes)
  replaceFile(join(target,'library/expansion-storyboards.txt'), normalized(join(app,'motion-expansion/storyboards.txt')))
  stageExpansionBrowser(app, target)
  const standalone=join(target,'library/preview.html')
  if (existsSync(standalone)) {
    let html=readFileSync(standalone,'utf8')
    html=html.replace('<script src="scene.js"></script>', '<script src="expansion-scene.js"></script><script src="scene.js"></script>')
      .replace(/<\/head>/i,'<link rel="stylesheet" href="expansion-scene.css"></head>')
      .replace('i.id === new URLSearchParams', 'i.publicationAllowed !== false && i.id === new URLSearchParams')
    replaceFile(standalone,html)
    replaceFile(join(target,'library/catalog-data.js'),`window.ROTA_CATALOG=${JSON.stringify(exp.catalog).replace(/</g,'\\u003c')};\n`)
  }
  const cliPath = join(target,'scripts/library.mjs')
  let cli = readFileSync(cliPath,'utf8').replace(/\r\n/g, '\n')
  cli = cli.replace('[catalog.version, "1.0.0"]', '[catalog.version, "1.1.0", "1.0.0"]')
  cli = cli.replace('if (!item) {', 'if (!item || item.publicationAllowed === false) {')
  cli = cli.replace('if (selection.aspect !== "9:16") errors.push("Seleção requer 9:16.");',
    'if (!["9:16","16:9","4:5","1:1"].includes(selection.aspect)) errors.push("Proporção inválida.");')
  cli = cli.replace('width: 1080,\n    height: 1920,', 'width: dims[0],\n    height: dims[1],')
  cli = cli.replace('function prepare(selection, output, mediaRoot) {',
    'function prepare(selection, output, mediaRoot) {\n  const dims = ({"9:16":[1080,1920],"16:9":[1920,1080],"4:5":[1080,1350],"1:1":[1080,1080]})[selection.aspect];')
  cli = cli.replace('"template-scene.css", "native-scene.js"]', '"template-scene.css", "native-scene.js", "expansion-scene.js", "expansion-scene.css"]')
  cli = cli.replace('copyFileSync(join(library, name), join(output, name));',
    `name === 'native-scene.js' ? writeFileSync(join(output, name), readFileSync(join(library, name), 'utf8').replace('crypto.randomUUID()', "'render-' + item.id")) : copyFileSync(join(library, name), join(output, name));`)
  cli = cli.replace('if (item.kind === "template" && params.screenMedia', 'if (!item.expansion && item.kind === "template" && params.screenMedia')
  cli = cli.replace('<style>body{margin:0}#main{position:relative;width:1080px;height:1920px;overflow:hidden}</style>',
    '<link rel="stylesheet" href="expansion-scene.css"><style>body{margin:0}#main{position:relative;width:${dims[0]}px;height:${dims[1]}px;overflow:hidden}</style>')
  cli = cli.replace('data-width="1080" data-height="1920" data-fps="30"', 'data-width="${dims[0]}" data-height="${dims[1]}" data-fps="30"')
  cli = cli.replace('<script src="native-scene.js"></script><script src="scene.js"></script>',
    '<script src="native-scene.js"></script><script src="expansion-scene.js"></script><script src="scene.js"></script>')
  cli = cli.replace('window.ROTA_RENDER_PROJECT = true;', 'window.ROTA_RENDER_PROJECT = true; window.ROTA_ASPECT = "${selection.aspect}";')
  replaceFile(cliPath, cli)
  const manifestPath = join(target,'manifest.json')
  const files = []
  const walk = folder => {
    for (const entry of readdirSync(folder,{withFileTypes:true})) {
      const path = join(folder,entry.name)
      if (entry.isDirectory()) walk(path)
      else if (entry.isFile() && path !== manifestPath) files.push({path:relative(target,path).split(sep).join('/'),sha256:hash(readFileSync(path))})
    }
  }
  walk(target)
  files.sort((a,b)=>a.path.localeCompare(b.path,'en'))
  replaceFile(manifestPath,json({catalogVersion:exp.catalog.version,releaseId:exp.releaseId,catalogSha256:exp.catalogSha256,
    files,previewFiles:files.filter(f=>f.path.startsWith('library/preview-online.')).map(f=>({name:f.path.slice(8),sha256:f.sha256})),derivedPosters:[]}))
  const audit = { ...baseAudit, releaseId:exp.releaseId, catalogVersion:exp.catalog.version, catalogSha256:exp.catalogSha256,
    method:`${baseAudit.method}; roteiros originais Rota validados por navegador`,
    items:[...baseAudit.items, ...exp.additions.map(i => ({ id:i.id, source:'local', revision:'1.2.0', category:i.category,
      sourceUrl:'local:rota-motion-studio/motion-expansion/storyboards.txt', sourceSha256:exp.sourceSha, license:'MIT',
      gitVerified:true, previewAutomated:true, decision:'allow', reason:'Roteiro original Rota, render e prévia validados.' }))] }
  writeFileSync(join(out,'expansion-audit.json'), json(audit))
  writeFileSync(join(out,'current.json'), json({ releaseId:exp.releaseId, catalogVersion:exp.catalog.version }))
  return exp
}
