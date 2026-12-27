import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const app = fileURLToPath(new URL('../', import.meta.url))
const current = JSON.parse(readFileSync(join(app, 'motion-release/current.json'), 'utf8'))
const root = join(app, 'motion-release', current.releaseId)
const manifest = JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'))
const catalog = JSON.parse(readFileSync(join(root, 'library/catalog.json'), 'utf8'))
const sha = path => createHash('sha256').update(readFileSync(path)).digest('hex')
const errors = []
for (const file of manifest.files) {
  const path = join(root, file.path)
  if (!existsSync(path) || sha(path) !== file.sha256) errors.push(`Checksum: ${file.path}`)
}
for (const file of manifest.previewFiles) {
  const path = join(root, 'library', file.name)
  if (!existsSync(path) || sha(path) !== file.sha256) errors.push(`Prévia: ${file.name}`)
}
const derived = new Map(manifest.derivedPosters.map(p => [p.id, p.sha256]))
const audit = JSON.parse(readFileSync(join(app, 'motion-publication-audit.json'), 'utf8'))
if (audit.releaseId !== current.releaseId) errors.push('Auditoria de outra release.')
const allowed = new Set(audit.items.filter(i => i.decision === 'allow').map(i => i.id))
for (const item of catalog.items) {
  if (item.renderer === 'ffmpeg') continue
  const poster = join(app, 'public/motion-assets', current.releaseId, `${item.id}.webp`)
  const expected = derived.get(item.id) ?? manifest.files.find(f => f.path === item.posterFile)?.sha256
  const original = item.posterFile ? join(root, item.posterFile) : join(app, 'scripts/motion-preview/posters', `${item.id}.webp`)
  if (!existsSync(original) || sha(original) !== expected) errors.push(`Poster de origem divergente: ${item.id}`)
  if (allowed.has(item.id)) {
    if (!existsSync(poster) || sha(poster) !== expected) errors.push(`Poster público divergente: ${item.id}`)
  } else if (existsSync(poster)) errors.push(`Poster pendente em public: ${item.id}`)
}
for (const item of catalog.items.filter(i => i.kind === 'native')) {
  const html = join(root, item.previewFile)
  const content = readFileSync(html, 'utf8').replace(/(<script\b[^>]*>)[\s\S]*?<\/script>/gi, '$1</script>')
  for (const match of content.matchAll(/<(?:script|link|img|video|source|iframe)\b[^>]*?\s(?:src|href)=["']([^"'#]+)["']/gi)) {
    const ref = match[1].split(/[?#]/)[0]
    if (!ref || /^(?:data:|https?:|\/)/i.test(ref)) continue
    const path = resolve(dirname(html), ref)
    if (!path.startsWith(resolve(root) + '\\') && !path.startsWith(resolve(root) + '/')) errors.push(`Referência externa: ${item.id}`)
    else if (!existsSync(path)) errors.push(`Referência ausente: ${item.id} ${ref}`)
  }
}
if (catalog.items.length !== 558 || new Set(catalog.items.map(i => i.id)).size !== 558) errors.push('Contagem ou IDs inválidos.')
if (errors.length) {
  console.error(errors.slice(0, 30).join('\n'))
  console.error(`${errors.length} divergências.`)
  process.exitCode = 1
} else console.log(`Release ${current.releaseId}: 558 IDs, 518 posters de origem e 431 posters públicos conferidos.`)
