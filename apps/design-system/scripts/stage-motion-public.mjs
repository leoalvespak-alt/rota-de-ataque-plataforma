import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { createExpansion, stageExpansionBrowser, verifiedExpansion } from '../motion-expansion/build.mjs'
import { reviewedAudit, writeAdaptedPreviews } from '../motion-expansion/legacy-review.mjs'

// Produz a projeção pública. O diretório bruto da release nunca é servido pelo Nginx.
const app = fileURLToPath(new URL('../', import.meta.url))
if (!process.argv[2]) throw Error('Informe um diretório de saída novo.')
const out = resolve(process.argv[2])
const base = join(app, 'motion-release')
const { releaseId: baseId } = JSON.parse(readFileSync(join(base, 'current.json'), 'utf8'))
const release = join(base, baseId)
const catalogBytes = readFileSync(join(release, 'library/catalog.json'))
const baseCatalog = JSON.parse(catalogBytes)
const audit = JSON.parse(readFileSync(join(app, 'motion-publication-audit.json'), 'utf8'))
if (audit.releaseId !== baseId || audit.catalogSha256 !== createHash('sha256').update(catalogBytes).digest('hex')) throw Error('Auditoria de outra release.')
const expansion = createExpansion(app, baseCatalog, baseId)
verifiedExpansion(app, expansion)
const { releaseId, catalog } = expansion
const reviewed = reviewedAudit(app,audit,baseCatalog,release)
const allowed = new Set(reviewed.items.filter(i => i.decision === 'allow').map(i => i.id))
const items = catalog.items.filter(i => !i.expansion && allowed.has(i.id))
if (!items.length || items.length !== allowed.size) throw Error('Lista pública inválida.')
const runtime = join(out, 'runtime', releaseId)
const copy = (path, dest = join(runtime, path), root = release) => {
  if (!/^[a-zA-Z0-9_./-]+$/.test(path) || path.includes('..')) throw Error(`Caminho inválido: ${path}`)
  mkdirSync(dirname(dest), { recursive: true })
  copyFileSync(join(root, path), dest)
}
for (const path of ['library/preview-online.html', 'library/preview-online.js', 'library/scene.js', 'library/scene.css',
  'library/template-scene.js', 'library/template-scene.css', 'library/typewriter.js', 'library/native-scene.js',
  'library/native-runtime/gsap.min.js', 'library/native-runtime/CustomEase.min.js', 'library/native-runtime/MotionPathPlugin.min.js']) copy(path)
for (const dir of ['library/brand', 'library/third-party/ai-fonts', 'library/sources/ai-video-library/assets/fonts']) {
  for (const name of readdirSync(join(release, dir))) copy(`${dir}/${name}`)
}
for (const item of items) {
  if (item.kind === 'native') for (const path of [item.source.file, item.previewFile, ...item.dependencies]) copy(path)
  if (item.renderer === 'ffmpeg') copy(item.source.file)
  if (item.renderer !== 'ffmpeg') {
    const dest = join(out,'assets',releaseId,`${item.id}.webp`)
    const previous = join(app,'public/motion-assets',baseId,`${item.id}.webp`)
    if (existsSync(previous)) { mkdirSync(dirname(dest),{recursive:true}); copyFileSync(previous,dest) }
    else if (item.posterFile) copy(item.posterFile,dest)
    else {
      const title=String(item.parameters.text?.default ?? item.name).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'})[c])
      const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="360" height="480"><rect width="360" height="480" fill="#17212b"/><path d="M24 125H336 M24 350H336" stroke="#c1121f" stroke-width="4"/><text x="24" y="100" fill="#f5f2ea" font-size="18" font-family="Arial">ROTA MOTION</text><text x="24" y="220" fill="#f5f2ea" font-size="16" font-family="Arial">${title.slice(0,32)}</text></svg>`
      mkdirSync(dirname(dest),{recursive:true}); await sharp(Buffer.from(svg)).webp({quality:82}).toFile(dest)
    }
  }
}
writeAdaptedPreviews(runtime,baseCatalog,new Set(reviewed.items.filter(i=>i.decision==='allow' && i.review).map(i=>i.id)))
stageExpansionBrowser(app, runtime)
const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'})[c])
for (const item of expansion.additions) {
  const p = item.parameters, title = p[item.scenes[0].title].default
  const words = title.split(' '), lines = ['']
  for (const word of words) { if ((lines.at(-1) + ' ' + word).length > 22) lines.push(''); lines[lines.length-1] += (lines.at(-1) ? ' ' : '') + word }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="640" viewBox="0 0 360 640"><rect width="360" height="640" fill="${p.background.default}"/><path d="M28 58H310 M28 560H310" stroke="${p.accent.default}" stroke-width="3"/><text x="28" y="45" fill="${p.foreground.default}" font-family="Arial" font-size="12">ROTA DE ATAQUE</text><text x="28" y="108" fill="${p.accent.default}" font-family="Arial" font-size="12">${escape(item.format.toUpperCase())}</text>${lines.slice(0,4).map((line,i)=>`<text x="28" y="${170+i*36}" fill="${p.foreground.default}" font-family="Arial" font-weight="bold" font-size="25">${escape(line)}</text>`).join('')}<g fill="${p.accent.default}"><rect x="28" y="385" width="${55 + item.scenes.length*18}" height="14"/><rect x="28" y="415" width="112" height="14" opacity=".7"/><rect x="28" y="445" width="75" height="14" opacity=".45"/></g><text x="28" y="590" fill="${p.foreground.default}" font-family="Arial" font-size="13">${escape(item.level)} · ${escape(item.scenes[0].layout)}</text></svg>`
  const dest = join(out,'assets',releaseId,`${item.id}.webp`)
  mkdirSync(dirname(dest), {recursive:true})
  await sharp(Buffer.from(svg)).webp({quality:82}).toFile(dest)
}
for (const dir of readdirSync(join(app, 'scripts/motion-preview/vendor/notices'), { withFileTypes: true })) {
  if (!dir.isDirectory()) continue
  const root = join(app, 'scripts/motion-preview/vendor/notices')
  for (const file of readdirSync(join(root, dir.name))) copy(`${dir.name}/${file}`, join(runtime, 'library/third-party/notices', dir.name, file), root)
}
mkdirSync(join(runtime, 'library'), { recursive: true })
writeFileSync(join(out, 'runtime', 'current.json'), JSON.stringify({ releaseId, catalogVersion: catalog.version, catalogSha256: expansion.catalogSha256 }) + '\n')
writeFileSync(join(runtime, 'library/catalog.json'), JSON.stringify({ ...catalog, releaseId, catalogSha256: expansion.catalogSha256,
  items:[...items,...expansion.additions], presets: catalog.presets.filter(preset => preset.items.every(item => allowed.has(item.id))) }) + '\n')
console.log(`${items.length + expansion.additions.length} recursos na projeção pública ${releaseId}.`)
