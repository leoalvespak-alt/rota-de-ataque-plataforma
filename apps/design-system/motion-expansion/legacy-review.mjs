import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, existsSync, unlinkSync } from 'node:fs'
import { posix, join } from 'node:path'

const sha = bytes => createHash('sha256').update(bytes).digest('hex')
const fonts = {
  Inter:'inter-latin-var.woff2', 'DM Sans':'inter-latin-var.woff2', Lato:'inter-latin-var.woff2',
  'Space Mono':'JetBrainsMono-500.woff2', 'JetBrains Mono':'JetBrainsMono-500.woff2',
  'Bebas Neue':'anton-regular.woff2', Anton:'anton-regular.woff2',
  'Space Grotesk':'inter-tight-latin-var.woff2', Montserrat:'poppins-latin-800-normal.woff2',
  Outfit:'poppins-latin-800-normal.woff2', Poppins:'poppins-latin-600-normal.woff2',
  'Libre Baskerville':'libre-caslon-condensed-700.woff2', 'Libre Franklin':'inter-latin-var.woff2',
  'Playfair Display':'playfair-display-latin-var.woff2', 'Instrument Serif':'instrument-serif-italic.woff2',
  Gabarito:'poppins-latin-800-normal.woff2', 'Big Shoulders Display':'oswald-700.woff2',
}
export function legacyCandidates(audit, catalog) {
  const byId = new Map(catalog.items.map(i => [i.id,i]))
  return audit.items.filter(i => i.decision === 'pending' && i.source !== 'reactvideoeditor/remotion-templates' &&
    ['heygen-com/hyperframes','Aaryan6/ai-video-library','breslavsky/hyper-motion'].includes(i.source))
    .map(record => ({record,item:byId.get(record.id)})).filter(({item}) => item)
}
export function adaptPreview(html, item) {
  if (item.kind !== 'native') return html
  const relative = path => posix.relative(posix.dirname(item.previewFile), path)
  if (item.source.repository === 'heygen-com/hyperframes') {
    const used = new Set()
    html = html.replace(/https:\/\/fonts\.googleapis\.com\/[^\s'"<>)]*/gi, url => {
      const decoded = url.replaceAll('&amp;','&')
      for (const family of new URL(decoded).searchParams.getAll('family')) used.add(family.split(':')[0])
      return 'ROTA_LOCAL_FONT'
    })
    html = html.replace(/<link\b[^>]*(?:ROTA_LOCAL_FONT|fonts\.gstatic\.com)[^>]*>/gi,'')
      .replace(/@import\s+(?:url\()?\s*['"]?ROTA_LOCAL_FONT['"]?\s*\)?\s*;?/gi,'')
    html = html.replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/gsap@[^'"\s<>]+\/dist\/(gsap|CustomEase|MotionPathPlugin)\.min\.js/gi,
      (_,name) => relative(`library/native-runtime/${name}.min.js`))
    const faces = [...used].filter(f => fonts[f]).map(f => `@font-face{font-family:'${f}';src:url('${relative(`library/sources/ai-video-library/assets/fonts/${fonts[f]}`)}');font-weight:100 900;font-style:normal;}`)
    if (faces.length) html = html.replace(/<\/head>/i, `<style>${faces.join('')}</style></head>`)
    if (/\b(?:src|href)\s*=\s*['"]https?:\/\//i.test(html) || /@import[^;]*https?:/i.test(html)) throw Error(`Dependência externa em ${item.id}`)
    if (item.id === 'hf-native-kinetic-center-build') html=html.replace(/<\/head>/i,'<style>#root{color:#f4f1eb!important}</style></head>')
    if (item.id === 'hf-native-starfield') html=html.replace(/<\/head>/i,'<style>body{background:#080d1d!important}</style></head>')
      .replace('twinkle * smooth(u) * smooth(1 - u)','Math.min(1, 2.2 * twinkle * smooth(u) * smooth(1 - u))')
  }
  if (item.source.repository === 'Aaryan6/ai-video-library' && !/\b(?:animation|@keyframes|requestAnimationFrame)\b/i.test(html)) {
    const target = item.source.file.includes('/assets/') ? 'body>img' : 'body>div:first-child'
    html = html.replace(/<\/head>/i, `<style>@keyframes rota-legacy-drift{from{transform:scale(1)}to{transform:scale(1.035)}}${target}{animation:rota-legacy-drift 6s ease-in-out both}</style></head>`)
  }
  return html
}
export function reviewedAudit(app, audit, catalog, release) {
  const proofPath = join(app,'motion-expansion/legacy-validation.json')
  if (!existsSync(proofPath)) return audit
  const proof = JSON.parse(readFileSync(proofPath,'utf8'))
  const candidates = new Map(legacyCandidates(audit,catalog).map(c => [c.record.id,c]))
  const passed = new Map(proof.items.filter(p => p.passed).map(p => [p.id,p]))
  return { ...audit, items:audit.items.map(record => {
    const candidate = candidates.get(record.id), test = passed.get(record.id)
    if (!candidate || !test) return record
    const source = readFileSync(join(release,candidate.item.source.file))
    if (sha(source) !== record.sourceSha256) throw Error(`Fonte divergente: ${record.id}`)
    const preview = candidate.item.kind === 'native' ? adaptPreview(readFileSync(join(release,candidate.item.previewFile),'utf8'),candidate.item) : ''
    if (sha(preview) !== test.previewSha256) throw Error(`Prévia divergente: ${record.id}`)
    return {...record,decision:'allow',previewAutomated:true,reason:`${record.license}: código e avisos revisados na revisão fixada. Prévia local validada; fontes remotas substituídas por fontes locais licenciadas quando aplicável.`,
      previewSha256:test.previewSha256, review:'Revisão da origem, dependências e prévia local'}
  }) }
}
export function writeAdaptedPreviews(target, catalog, ids) {
  for (const item of catalog.items.filter(i => ids.has(i.id) && i.kind === 'native')) {
    const path = join(target,item.previewFile)
    if (!existsSync(path)) throw Error(`Prévia ausente: ${item.id}`)
    const original = readFileSync(path,'utf8'), adapted = adaptPreview(original,item)
    if (adapted !== original) { unlinkSync(path); writeFileSync(path,adapted) }
  }
}
export const previewHash = value => sha(value)
