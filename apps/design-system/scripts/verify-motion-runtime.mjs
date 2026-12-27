import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const app = fileURLToPath(new URL('../', import.meta.url))
const staged = resolve(process.argv[2])
const expandedAudit = join(staged, 'expansion-audit.json')
const audit = JSON.parse(readFileSync(existsSync(expandedAudit) ? expandedAudit : join(app, 'motion-publication-audit.json'), 'utf8'))
const root = join(staged, audit.releaseId)
const catalog = JSON.parse(readFileSync(join(root, 'library/catalog.json'), 'utf8'))
const allowed = new Set(audit.items.filter(i => i.decision === 'allow').map(i => i.id))
const items = catalog.items.filter(i => allowed.has(i.id))
const needed = new Set(items.flatMap(i => [i.source.file, i.renderFile, i.previewFile, i.posterFile, ...i.dependencies].filter(Boolean)))
for (const item of catalog.items.filter(i => !allowed.has(i.id))) {
  if (!needed.has(item.source.file) && existsSync(join(root, item.source.file))) throw Error(`Fonte pendente no runtime: ${item.id}`)
}
const dir = mkdtempSync(join(tmpdir(), 'rota-runtime-test-'))
const runtime = root
const cli = join(root, 'scripts/library.mjs')
const defaults = item => Object.fromEntries(Object.entries(item.parameters).map(([key, rule]) => [key, rule.default]))
const entry = (item, order) => ({ id: item.id, order, params: defaults(item) })
const template = items.find(i => i.kind === 'template')
const visuals = items.filter(i => i.renderer !== 'ffmpeg')
const options = { env: { ...process.env, ROTA_MOTION_RUNTIME: runtime }, stdio: 'pipe' }
try {
  for (const renderer of new Set(visuals.map(item => item.renderer))) {
    const group = visuals.filter(item => item.renderer === renderer)
    for (let start = 0; start < group.length; start += 20) {
      const input = join(dir, 'selection.json')
      writeFileSync(input, JSON.stringify({ catalogVersion: catalog.version, aspect: '9:16', renderer,
        items: group.slice(start, start + 20).map((item, index) => entry(item, index + 1)) }))
      execFileSync(process.execPath, [cli, 'validate', input, dir], options)
    }
  }
  for (const [index, item] of [template, visuals.find(item => item.kind === 'native')].entries()) {
    const input = join(dir, 'selection.json')
    writeFileSync(input, JSON.stringify({ catalogVersion: catalog.version, aspect: '9:16', renderer: item.renderer, items: [entry(item, 1)] }))
    const output = join(dir, `prepared-${index}`)
    execFileSync(process.execPath, [cli, 'prepare', input, output, dir], options)
    if (!existsSync(join(output, 'selection.json'))) throw Error('Preparo incompleto.')
  }
  console.log(`${visuals.length} seleções visuais autorizadas validadas no runtime reduzido.`)
} finally { rmSync(dir, { recursive: true, force: true }) }
