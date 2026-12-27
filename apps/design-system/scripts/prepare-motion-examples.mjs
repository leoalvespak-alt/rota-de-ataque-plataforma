import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// Prepara seleções locais. Não executa o motor Remotion.
const app = fileURLToPath(new URL('../', import.meta.url))
const { releaseId } = JSON.parse(readFileSync(join(app, 'motion-release/current.json'), 'utf8'))
const release = join(app, 'motion-release', releaseId)
const catalog = JSON.parse(readFileSync(join(release, 'library/catalog.json'), 'utf8'))
const out = resolve(process.argv[2]), media = resolve(process.argv[3])
mkdirSync(join(out, 'midia'), { recursive: true })
copyFileSync(media, join(out, 'midia', 'demo.png'))
const defaults = item => Object.fromEntries(Object.entries(item.parameters).map(([key, rule]) => [key, rule.default]))
const sfx = catalog.items.find(item => item.renderer === 'ffmpeg')
for (const [renderer, id] of [['hyperframes', 'rota-template-urgente-plantao'], ['remotion', 'rve-slide-text']]) {
  const item = catalog.items.find(i => i.id === id)
  const params = { ...defaults(item), media: 'midia/demo.png', ...(renderer === 'remotion' ? { text: 'EXEMPLO DE TESTE' } : {}) }
  const selection = { catalogVersion: catalog.version, aspect: '9:16', renderer, items: [
    { id, order: 1, params }, { id: sfx.id, order: 2, params: defaults(sfx) },
  ] }
  const input = join(out, `${renderer}.json`), prepared = join(out, `preparado-${renderer}`)
  writeFileSync(input, JSON.stringify(selection, null, 2) + '\n')
  const cli = join(release, 'scripts/library.mjs')
  const options = { env: { ...process.env, ROTA_MOTION_RUNTIME: release }, stdio: 'pipe' }
  execFileSync(process.execPath, [cli, 'validate', input, out], options)
  execFileSync(process.execPath, [cli, 'prepare', input, prepared, out], options)
  console.log(`${renderer}: seleção validada e preparada em ${prepared}`)
}
