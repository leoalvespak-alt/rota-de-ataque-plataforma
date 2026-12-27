import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const app = fileURLToPath(new URL('../', import.meta.url))
const root = join(app, '../..')
const current = JSON.parse(readFileSync(join(app, 'motion-release/current.json'), 'utf8'))
const paths = [`apps/design-system/motion-release/${current.releaseId}`, `apps/design-system/public/motion-assets/${current.releaseId}`]
const entries = execFileSync('git', ['ls-files', '--stage', '-z', '--', ...paths], { cwd: root, maxBuffer: 16 * 1024 * 1024 })
  .toString('utf8').split('\0').filter(Boolean)
const manifest = JSON.parse(readFileSync(join(app, 'motion-release', current.releaseId, 'manifest.json'), 'utf8'))
const audit = JSON.parse(readFileSync(join(app, 'motion-publication-audit.json'), 'utf8'))
const catalog = JSON.parse(readFileSync(join(app, 'motion-release', current.releaseId, 'library/catalog.json'), 'utf8'))
const allowed = new Set(audit.items.filter(item => item.decision === 'allow').map(item => item.id))
const expectedCount = manifest.files.length + manifest.previewFiles.length + 1 + catalog.items.filter(item => item.renderer !== 'ffmpeg' && allowed.has(item.id)).length
if (entries.length !== expectedCount) throw Error(`Índice incompleto: ${entries.length}/${expectedCount}.`)
for (const entry of entries) {
  const match = entry.match(/^\d+ ([a-f0-9]{40}) 0\t(.+)$/s)
  if (!match) throw Error('Entrada de índice inválida.')
  const [, expected, path] = match
  const bytes = readFileSync(join(root, path))
  const actual = createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex')
  if (actual !== expected) throw Error(`Bytes do índice divergentes: ${path}`)
}
console.log(`${entries.length} arquivos da release e dos posters conferidos no índice Git.`)
