import { chromium } from 'playwright'
import JSZip from 'jszip'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

// Reabre o ZIP exportado pela interface e renderiza o exemplo HyperFrames sem áudio.
const app = fileURLToPath(new URL('../', import.meta.url))
const zipPath = resolve(process.argv[2]), jsonPath = resolve(process.argv[3]), out = resolve(process.argv[4])
const { releaseId } = JSON.parse(readFileSync(join(app, 'motion-release/current.json'), 'utf8'))
const release = join(app, 'motion-release', releaseId)
const zip = await JSZip.loadAsync(readFileSync(zipPath))
const selection = JSON.parse(await zip.file('proximo-video.json').async('string'))
assert.deepEqual(selection, JSON.parse(readFileSync(jsonPath, 'utf8')))
assert.equal(selection.renderer, 'hyperframes')
const catalog = JSON.parse(readFileSync(join(release, 'library/catalog.json'), 'utf8'))
const byId = new Map(catalog.items.map(i => [i.id, i]))
for (const entry of selection.items) {
  assert.equal(byId.get(entry.id)?.kind, 'template')
  assert.ok(!entry.params.narration && !entry.params.wordsFile)
}
mkdirSync(join(out, 'midia'), { recursive: true })
for (const entry of selection.items) for (const value of Object.values(entry.params)) {
  if (typeof value !== 'string' || !value.startsWith('midia/')) continue
  assert.match(value, /^midia\/[\w-]+\.[a-z0-9]+$/i)
  const member = zip.file(value)
  assert.ok(member, `Mídia ausente: ${value}`)
  const bytes = await member.async('nodebuffer')
  assert.ok(bytes.length <= 64 * 1024 * 1024)
  writeFileSync(join(out, value), bytes)
}
const input = join(out, 'proximo-video.json'), prepared = join(out, 'preparado')
writeFileSync(input, JSON.stringify(selection, null, 2) + '\n')
const cli = join(release, 'scripts/library.mjs')
const options = { env: { ...process.env, ROTA_MOTION_RUNTIME: release }, stdio: 'pipe' }
execFileSync(process.execPath, [cli, 'validate', input, out], options)
execFileSync(process.execPath, [cli, 'prepare', input, prepared, out], options)
assert.deepEqual(JSON.parse(readFileSync(join(prepared, 'selection.json'), 'utf8')), selection)
const project = JSON.parse(readFileSync(join(prepared, 'project.json'), 'utf8'))
const temp = mkdtempSync(join(tmpdir(), 'rota-roundtrip-'))
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--allow-file-access-from-files'] })
try {
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 })
  await page.goto(pathToFileURL(join(prepared, 'index.html')).href, { waitUntil: 'load' })
  await page.evaluate(() => document.fonts.ready)
  for (let frame = 0; frame < Math.ceil(project.duration * 15); frame++) {
    await page.evaluate(t => { window.__timelines.main.seek(t, false); return true }, frame / 15)
    await page.screenshot({ type: 'jpeg', quality: 88, path: join(temp, `frame-${String(frame).padStart(5, '0')}.jpg`) })
  }
  const video = join(out, 'composicao-da-selecao.mp4')
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', '15', '-i', join(temp, 'frame-%05d.jpg'),
    '-vf', 'fps=30', '-an', '-c:v', 'libx264', '-threads', '2', '-preset', 'ultrafast', '-crf', '23', '-pix_fmt', 'yuv420p', video])
  const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', video], { encoding: 'utf8' }))
  assert.equal(probe.streams[0].width, 1080); assert.equal(probe.streams[0].height, 1920)
  writeFileSync(join(out, 'ffprobe.json'), JSON.stringify(probe, null, 2) + '\n')
  console.log(`Seleção do navegador renderizada em ${video}`)
} finally {
  await browser.close()
  if (dirname(resolve(temp)) !== resolve(tmpdir()) || !basename(temp).startsWith('rota-roundtrip-')) throw Error('Diretório temporário inválido.')
  rmSync(temp, { recursive: true, force: true })
}
