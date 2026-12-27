import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// Prepara somente os arquivos autorizados para as imagens da API e do worker.
const app = fileURLToPath(new URL('../', import.meta.url))
if (!process.argv[2]) throw Error('Informe um diretório de saída novo.')
const out = resolve(process.argv[2])
if (existsSync(out)) throw Error('O diretório de saída já existe.')
const base = join(app, 'motion-release')
const current = JSON.parse(readFileSync(join(base, 'current.json'), 'utf8'))
const audit = JSON.parse(readFileSync(join(app, 'motion-publication-audit.json'), 'utf8'))
const history = join(app, 'motion-publication-audits')
const audits = [audit, ...(existsSync(history) ? readdirSync(history).filter(f => f.endsWith('.json'))
  .map(f => JSON.parse(readFileSync(join(history, f), 'utf8'))) : [])]
const sha = bytes => createHash('sha256').update(bytes).digest('hex')
mkdirSync(out, { recursive: true })
copyFileSync(join(base, 'current.json'), join(out, 'current.json'))
for (const record of audits) {
  if (!/^\d+\.\d+\.\d+-[a-f0-9]{16}$/.test(record.releaseId)) throw Error('Release inválida.')
  const source = join(base, record.releaseId), target = join(out, record.releaseId)
  const catalogBytes = readFileSync(join(source, 'library/catalog.json'))
  if (sha(catalogBytes) !== record.catalogSha256) throw Error('Catálogo divergente.')
  const catalog = JSON.parse(catalogBytes), manifest = JSON.parse(readFileSync(join(source, 'manifest.json'), 'utf8'))
  const allowed = new Set(record.items.filter(item => item.decision === 'allow').map(item => item.id))
  const paths = new Set()
  for (const item of catalog.items.filter(item => allowed.has(item.id))) {
    for (const path of [item.source.file, item.renderFile, item.previewFile, item.posterFile, ...item.dependencies].filter(Boolean)) paths.add(path)
  }
  const copy = (path, expected) => {
    if (!/^[a-zA-Z0-9_./-]+$/.test(path) || path.includes('..') || path.startsWith('/')) throw Error('Caminho inválido.')
    const bytes = readFileSync(join(source, path))
    if (expected && sha(bytes) !== expected) throw Error(`Hash divergente: ${path}`)
    mkdirSync(dirname(join(target, path)), { recursive: true })
    copyFileSync(join(source, path), join(target, path))
  }
  for (const file of manifest.files) {
    const scoped = file.path.startsWith('library/sources/') || file.path.startsWith('library/posters/')
    const fonts = file.path.startsWith('library/sources/ai-video-library/assets/fonts/')
    if (!scoped || fonts || paths.has(file.path)) copy(file.path, file.sha256)
  }
  for (const file of manifest.previewFiles) copy(`library/${file.name}`, file.sha256)
  copy('manifest.json')
  console.log(`${record.releaseId}: ${allowed.size} IDs autorizados no runtime.`)
}
if (!audits.some(record => record.releaseId === current.releaseId)) throw Error('Auditoria atual ausente.')
