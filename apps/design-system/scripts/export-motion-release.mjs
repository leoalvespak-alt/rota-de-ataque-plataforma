import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve, posix } from 'node:path'
import { fileURLToPath } from 'node:url'

const app = fileURLToPath(new URL('../', import.meta.url))
const source = resolve(process.argv[2] ?? '')
if (!process.argv[2]) throw Error('Informe a pasta do Motion Studio.')
const read = (path) => readFileSync(path)
const hash = (data) => createHash('sha256').update(data).digest('hex')
const catalog = JSON.parse(read(join(source, 'library/catalog.json')))
if (catalog.version !== '1.1.0' || catalog.items.length !== 558 || new Set(catalog.items.map(i => i.id)).size !== 558) {
  throw Error('O catálogo não corresponde à revisão esperada.')
}
const files = new Set([
  'library/catalog.json', 'library/import-inventory.json', 'library/scene.js', 'library/scene.css', 'library/typewriter.js',
  'library/template-scene.js', 'library/template-scene.css', 'library/native-scene.js',
  'library/brand/Rajdhani-Bold.ttf', 'library/brand/IBMPlexSans.ttf',
  'library/brand/rajdhani-OFL.txt', 'library/brand/ibmplexsans-OFL.txt',
  'scripts/library.mjs', 'scripts/engine.mjs', 'package.json', 'package-lock.json',
  'engines/remotion/index.jsx', 'engines/remotion/library.jsx', 'engines/remotion/measure.jsx',
  'engines/remotion/package.json', 'engines/remotion/package-lock.json', 'LICENSE', 'THIRD-PARTY-NOTICES.md',
])
for (const item of catalog.items) {
  for (const path of [item.source.file, item.renderFile, item.previewFile, item.posterFile, ...item.dependencies].filter(Boolean)) files.add(path)
  if (hash(read(join(source, item.source.file))) !== item.source.sha256) throw Error(`Fonte alterada: ${item.id}`)
}
const nativePreviews = new Set(catalog.items.filter(item => item.kind === 'native').map(item => item.previewFile))
const fontRoot = join(app, 'scripts/motion-preview/vendor/ai-fonts')
const fontManifest = JSON.parse(read(join(fontRoot, 'manifest.json')))
const vendorFiles = new Map()
for (const file of ['manifest.json', ...new Set(fontManifest.flatMap(f => [f.file, f.licenseFile]))]) {
  const target = file.endsWith('.woff2') || file.endsWith('.ttf')
    ? `library/sources/ai-video-library/assets/fonts/${file}` : `library/third-party/ai-fonts/${file}`
  vendorFiles.set(target, join(fontRoot, file)); files.add(target)
}
for (const font of fontManifest) if (hash(read(join(fontRoot, font.file))) !== font.sha256) throw Error(`Fonte alterada: ${font.file}`)
function releaseBytes(path) {
  if (vendorFiles.has(path)) return read(vendorFiles.get(path))
  if (path === 'library/native-scene.js') return read(join(app, 'scripts/motion-preview/native-scene.js'))
  if (path === 'scripts/library.mjs') {
    const script = read(join(source, path)).toString('utf8')
    const marker = 'const visuals = [],'
    if (!script.includes(marker)) throw Error('Preparo Motion incompatível.')
    return Buffer.from(script.replace(marker, `const fonts = join(library, 'sources/ai-video-library/assets/fonts');
  const fontOut = join(output, 'library/sources/ai-video-library/assets/fonts');
  mkdirSync(fontOut, { recursive: true });
  for (const font of JSON.parse(readFileSync(join(library, 'third-party/ai-fonts/manifest.json'), 'utf8'))) copyFileSync(join(fonts, font.file), join(fontOut, font.file));
  const visuals = [],`))
  }
  const bytes = read(join(source, path))
  if (!nativePreviews.has(path)) return bytes
  let html = bytes.toString('utf8').replaceAll('e.source===parent',
    'e.source===parent&&e.origin===location.origin&&e.data?.id===new URLSearchParams(location.search).get("id")&&e.data?.session===new URLSearchParams(location.search).get("session")')
  for (const plugin of ['gsap', 'CustomEase']) {
    const local = posix.relative(posix.dirname(path), `library/native-runtime/${plugin}.min.js`)
    html = html.replaceAll(`https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/${plugin}.min.js`, local)
  }
  if (!html.includes('e.origin===location.origin')) throw Error(`Protocolo nativo desconhecido: ${path}`)
  return Buffer.from(html)
}
const entries = [...files].sort().map(path => {
  if (path.includes('..') || path.includes('\\') || path.startsWith('/')) throw Error(`Caminho inválido: ${path}`)
  return { path, sha256: hash(releaseBytes(path)) }
})
const previewFiles = ['preview.html', 'preview.js'].map(name => ({
  name: name.replace('preview.', 'preview-online.'), sourceName: name,
  sha256: hash(read(join(app, 'scripts/motion-preview', name))),
}))
const derivedPosters = catalog.items.filter(item => !item.posterFile && item.renderer !== 'ffmpeg').map(item => ({
  id: item.id, sha256: hash(read(join(app, 'scripts/motion-preview/posters', `${item.id}.webp`))),
}))
const releaseId = `${catalog.version}-${hash(JSON.stringify({ entries, previewFiles, derivedPosters })).slice(0, 16)}`
const output = join(app, 'motion-release', releaseId)
const publicDir = join(app, 'public/motion-assets', releaseId)
const auditPath = join(app, 'motion-publication-audit.json')
const audit = existsSync(auditPath) ? JSON.parse(read(auditPath)) : undefined
const publicIds = new Set(audit?.releaseId === releaseId ? audit.items.filter(i => i.decision === 'allow').map(i => i.id) : [])
for (const { path } of entries) {
  const target = join(output, path)
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, releaseBytes(path))
}
for (const item of catalog.items) {
  if (item.renderer === 'ffmpeg' || !publicIds.has(item.id)) continue
  const target = join(publicDir, `${item.id}.webp`)
  mkdirSync(dirname(target), { recursive: true })
  copyFileSync(item.posterFile ? join(source, item.posterFile) : join(app, 'scripts/motion-preview/posters', `${item.id}.webp`), target)
}
for (const { name, sourceName } of previewFiles) {
  copyFileSync(join(app, 'scripts/motion-preview', sourceName), join(output, 'library', name))
}
writeFileSync(join(output, 'manifest.json'), JSON.stringify({ catalogVersion: catalog.version, releaseId, files: entries, previewFiles, derivedPosters }, null, 2) + '\n')
writeFileSync(join(app, 'motion-release/current.json'), JSON.stringify({ releaseId, catalogVersion: catalog.version }, null, 2) + '\n')
console.log(`${releaseId}: ${entries.length} arquivos, ${catalog.items.length} recursos.`)
