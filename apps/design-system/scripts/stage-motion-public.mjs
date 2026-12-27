import { createHash } from 'node:crypto'
import { copyFileSync, mkdirSync, readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// Produz a projeção pública. O diretório bruto da release nunca é servido pelo Nginx.
const app = fileURLToPath(new URL('../', import.meta.url))
if (!process.argv[2]) throw Error('Informe um diretório de saída novo.')
const out = resolve(process.argv[2])
const base = join(app, 'motion-release')
const { releaseId } = JSON.parse(readFileSync(join(base, 'current.json'), 'utf8'))
const release = join(base, releaseId)
const catalogBytes = readFileSync(join(release, 'library/catalog.json'))
const catalog = JSON.parse(catalogBytes)
const audit = JSON.parse(readFileSync(join(app, 'motion-publication-audit.json'), 'utf8'))
if (audit.releaseId !== releaseId || audit.catalogSha256 !== createHash('sha256').update(catalogBytes).digest('hex')) throw Error('Auditoria de outra release.')
const allowed = new Set(audit.items.filter(i => i.decision === 'allow').map(i => i.id))
const items = catalog.items.filter(i => allowed.has(i.id))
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
  if (item.renderer !== 'ffmpeg') copy(`${item.id}.webp`, join(out, 'assets', releaseId, `${item.id}.webp`), join(app, 'public/motion-assets', releaseId))
}
for (const dir of readdirSync(join(app, 'scripts/motion-preview/vendor/notices'), { withFileTypes: true })) {
  if (!dir.isDirectory()) continue
  const root = join(app, 'scripts/motion-preview/vendor/notices')
  for (const file of readdirSync(join(root, dir.name))) copy(`${dir.name}/${file}`, join(runtime, 'library/third-party/notices', dir.name, file), root)
}
mkdirSync(join(runtime, 'library'), { recursive: true })
writeFileSync(join(out, 'runtime', 'current.json'), JSON.stringify({ releaseId, catalogVersion: catalog.version, catalogSha256: audit.catalogSha256 }) + '\n')
writeFileSync(join(runtime, 'library/catalog.json'), JSON.stringify({ ...catalog, releaseId, catalogSha256: audit.catalogSha256,
  items, presets: catalog.presets.filter(preset => preset.items.every(item => allowed.has(item.id))) }) + '\n')
console.log(`${items.length} recursos na projeção pública ${releaseId}.`)
