import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import JSZip from 'jszip'

const app = fileURLToPath(new URL('../', import.meta.url))
const record = JSON.parse(readFileSync(join(app, 'motion-source-provenance.json'), 'utf8'))
const hash = path => createHash('sha256').update(readFileSync(path)).digest('hex')
const current = JSON.parse(readFileSync(join(app, 'motion-release/current.json'), 'utf8'))
assert.equal(current.releaseId, record.releaseId)
assert.equal(hash(join(app, 'motion-release', current.releaseId, 'library/catalog.json')), record.catalogSha256)
const release = join(app, 'motion-release', current.releaseId)
const lock = JSON.parse(readFileSync(join(release, 'package-lock.json'), 'utf8'))
const remotionLock = JSON.parse(readFileSync(join(release, 'engines/remotion/package-lock.json'), 'utf8'))
for (const [name, expected] of Object.entries(record.runtimePackages)) {
  const entry = (name === 'remotion' ? remotionLock : lock).packages[`node_modules/${name}`]
  assert.equal(entry.version, expected.version)
  assert.equal(entry.integrity, expected.integrity)
}
if (process.argv[2]) {
  const source = process.argv[2]
  for (const [path, expected] of [['library/catalog.json', record.catalogSha256], ['SKILL.md', record.skillMarkdownSha256],
    ['plugin.json', record.skillPluginManifestSha256], ['scripts/library.mjs', record.canonicalCliSha256]]) {
    assert.equal(hash(join(source, path)), expected, `Arquivo divergente: ${path}`)
  }
  assert.equal(JSON.parse(readFileSync(join(source, 'plugin.json'), 'utf8')).version, record.skillVersion)
}
if (process.argv[3]) {
  const bytes = readFileSync(process.argv[3])
  const digest = data => createHash('sha256').update(data).digest('hex')
  assert.equal(digest(bytes), record.pluginArchiveSha256)
  const archive = await JSZip.loadAsync(bytes)
  for (const [path, expected] of [['.codex-plugin/plugin.json', record.codexPluginManifestSha256],
    ['skills/rota-motion-studio/plugin.json', record.skillPluginManifestSha256],
    ['skills/rota-motion-studio/SKILL.md', record.skillMarkdownSha256],
    ['skills/rota-motion-studio/library/catalog.json', record.catalogSha256]]) {
    const file = archive.file(path)
    assert.ok(file, `Arquivo ausente: ${path}`)
    assert.equal(digest(await file.async('nodebuffer')), expected, `Arquivo divergente: ${path}`)
  }
}
console.log('Proveniência da release conferida' + (process.argv[2] ? ' com a skill canônica.' : '.'))
