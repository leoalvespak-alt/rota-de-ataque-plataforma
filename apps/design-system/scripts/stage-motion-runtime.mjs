import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { stageExpansionRuntime } from '../motion-expansion/build.mjs'
import { reviewedAudit } from '../motion-expansion/legacy-review.mjs'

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
const currentRelease = join(base,current.releaseId)
const currentCatalog = JSON.parse(readFileSync(join(currentRelease,'library/catalog.json'),'utf8'))
const reviewed = reviewedAudit(app,audit,currentCatalog,currentRelease)
mkdirSync(out, { recursive: true })
copyFileSync(join(base, 'current.json'), join(out, 'current.json'))
for (const record of audits) {
  if (!/^\d+\.\d+\.\d+-[a-f0-9]{16}$/.test(record.releaseId)) throw Error('Release inválida.')
  const source = join(base, record.releaseId), target = join(out, record.releaseId)
  const catalogBytes = readFileSync(join(source, 'library/catalog.json'))
  if (sha(catalogBytes) !== record.catalogSha256) throw Error('Catálogo divergente.')
  const catalog = JSON.parse(catalogBytes), manifest = JSON.parse(readFileSync(join(source, 'manifest.json'), 'utf8'))
  const effective = record.releaseId === current.releaseId ? reviewed : record
  const allowed = new Set(effective.items.filter(item => item.decision === 'allow').map(item => item.id))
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
const expanded = stageExpansionRuntime(app, out, current.releaseId, reviewed)
// A identidade do catálogo permanece estável quando apenas o preparador muda.
const expandedRoot = join(out, expanded.releaseId)
const cliPath = join(expandedRoot, 'scripts/library.mjs')
const cli = readFileSync(cliPath, 'utf8')
const copy = 'copyFileSync(join(library, name), join(output, name));'
if (!cli.includes(copy)) throw Error('Preparador Motion incompatível.')
const deterministic = `name === 'native-scene.js' ? writeFileSync(join(output, name), readFileSync(join(library, name), 'utf8').replace('crypto.randomUUID()', "'render-' + item.id")) : ${copy}`
const fixedCli = cli.replace(copy, deterministic)
writeFileSync(cliPath, fixedCli)
const manifestPath = join(expandedRoot, 'manifest.json')
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
const cliRecord = manifest.files.find(file => file.path === 'scripts/library.mjs')
if (!cliRecord) throw Error('Preparador ausente no manifesto.')
cliRecord.sha256 = sha(Buffer.from(fixedCli))
writeFileSync(manifestPath, JSON.stringify(manifest) + '\n')
console.log(`Release expandida ${expanded.releaseId}: ${expanded.additions.length} recursos originais.`)
