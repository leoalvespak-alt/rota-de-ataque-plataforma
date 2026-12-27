import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'

const app = fileURLToPath(new URL('../', import.meta.url))
const base = join(app, 'motion-release')
const { releaseId } = JSON.parse(readFileSync(join(base, 'current.json'), 'utf8'))
const release = join(base, releaseId)
const catalog = JSON.parse(readFileSync(join(release, 'library/catalog.json'), 'utf8'))
const temp = mkdtempSync(join(tmpdir(), 'motion-contract-'))
const runtime = process.argv[2] ?? release
try {
  for (const [name, id, renderer] of [
    ['template', 'rota-template-urgente-plantao', 'hyperframes'],
    ['remotion', 'rve-slide-text', 'remotion'],
  ]) {
    const item = catalog.items.find(i => i.id === id)
    const sfx = catalog.items.find(i => i.renderer === 'ffmpeg')
    const defaults = item => Object.fromEntries(Object.entries(item.parameters).map(([k, r]) => [k, r.default]))
    const selection = { catalogVersion: catalog.version, aspect: '9:16', renderer, items: [
      { id, order: 1, params: defaults(item) }, { id: sfx.id, order: 2, params: defaults(sfx) },
    ] }
    const input = join(temp, `${name}.json`)
    const output = join(temp, name)
    writeFileSync(input, JSON.stringify(selection))
    const cli = join(release, 'scripts/library.mjs')
    const options = { env: { ...process.env, ROTA_MOTION_RUNTIME: runtime }, stdio: 'pipe' }
    execFileSync(process.execPath, [cli, 'validate', input, temp], options)
    execFileSync(process.execPath, [cli, 'prepare', input, output, temp], options)
    assert.deepEqual(JSON.parse(readFileSync(join(output, 'selection.json'), 'utf8')), selection)
    const project = JSON.parse(readFileSync(join(output, 'project.json'), 'utf8'))
    if (name === 'template') assert.equal(project.scenes.length, 4)
    console.log(`${name}: validação e preparo concluídos.`)
  }
} finally { rmSync(temp, { recursive: true, force: true }) }
