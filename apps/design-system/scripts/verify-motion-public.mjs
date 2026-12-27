import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const app = fileURLToPath(new URL('../', import.meta.url))
const stage = resolve(process.argv[2] ?? '')
const audit = JSON.parse(readFileSync(join(app, 'motion-publication-audit.json'), 'utf8'))
const current = JSON.parse(readFileSync(join(stage, 'runtime/current.json'), 'utf8'))
if (current.releaseId !== audit.releaseId || current.catalogSha256 !== audit.catalogSha256) throw Error('Marcador público divergente.')
const release = join(app, 'motion-release', audit.releaseId)
const runtime = join(stage, 'runtime', audit.releaseId, 'library')
const catalog = JSON.parse(readFileSync(join(runtime, 'catalog.json'), 'utf8'))
if (catalog.releaseId !== audit.releaseId || catalog.catalogSha256 !== audit.catalogSha256) throw Error('Versão pública divergente.')
const allowed = new Set(audit.items.filter(i => i.decision === 'allow').map(i => i.id))
const actual = new Set(catalog.items.map(i => i.id))
if (actual.size !== allowed.size || [...actual].some(id => !allowed.has(id))) throw Error('Índice público divergente.')
const posters = join(stage, 'assets', audit.releaseId)
const expected = new Set(catalog.items.filter(i => i.renderer !== 'ffmpeg').map(i => `${i.id}.webp`))
if (readdirSync(posters).some(file => !expected.has(file)) || [...expected].some(file => !existsSync(join(posters, file)))) throw Error('Posters divergentes.')
const manifest = JSON.parse(readFileSync(join(release, 'manifest.json'), 'utf8'))
const hashes = new Map(manifest.files.map(f => [f.path, f.sha256]))
const sha = data => createHash('sha256').update(data).digest('hex')
let audio = 0
for (const item of catalog.items) {
  const paths = item.kind === 'native' ? [item.source.file, item.previewFile, ...item.dependencies] : item.renderer === 'ffmpeg' ? [item.source.file] : []
  for (const path of paths) {
    const file = join(stage, 'runtime', audit.releaseId, path)
    if (!existsSync(file) || sha(readFileSync(file)) !== hashes.get(path)) throw Error(`Arquivo divergente: ${path}`)
  }
  if (item.renderer === 'ffmpeg') {
    const file = join(stage, 'runtime', audit.releaseId, item.source.file)
    const data = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file], { encoding: 'utf8' }))
    if (!data.streams.some(s => s.codec_type === 'audio') || !(Number(data.format.duration) > 0)) throw Error(`Áudio inválido: ${item.id}`)
    audio++
  }
}
console.log(`${actual.size} IDs públicos, ${expected.size} posters e ${audio} SFX conferidos na projeção.`)
