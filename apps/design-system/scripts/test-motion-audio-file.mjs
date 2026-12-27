import { chromium } from 'playwright'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

// Reprodução sob demanda por file://, com saída do elemento silenciada.
const app = fileURLToPath(new URL('../', import.meta.url))
const audit = JSON.parse(readFileSync(join(app, 'motion-publication-audit.json'), 'utf8'))
const release = process.env.MOTION_TEST_STAGE
  ? join(resolve(process.env.MOTION_TEST_STAGE), 'runtime', audit.releaseId)
  : join(app, 'motion-release', audit.releaseId)
const catalog = JSON.parse(readFileSync(join(release, 'library/catalog.json'), 'utf8'))
const items = catalog.items.filter(item => item.renderer === 'ffmpeg').map(item => ({
  id: item.id, url: pathToFileURL(join(release, item.source.file)).href,
}))
const out = resolve(process.argv[2])
mkdirSync(out, { recursive: true })
const temp = mkdtempSync(join(tmpdir(), 'rota-audio-test-'))
writeFileSync(join(temp, 'index.html'), '<!doctype html><title>Teste de áudio</title>')
const browser = await chromium.launch({ channel: 'msedge', headless: true,
  args: ['--allow-file-access-from-files', '--autoplay-policy=no-user-gesture-required'] })
try {
  const page = await browser.newPage()
  await page.goto(pathToFileURL(join(temp, 'index.html')).href)
  const results = await page.evaluate(async entries => {
    const results = []
    let cursor = 0
    await Promise.all(Array.from({ length: 4 }, async () => {
      while (cursor < entries.length) {
        const entry = entries[cursor++]
        const audio = new Audio()
        audio.preload = 'none'; audio.muted = true
        try {
          audio.src = entry.url
          await audio.play()
          await new Promise((resolve, reject) => {
            const timeout = setTimeout(() => reject(Error('Tempo excedido')), 12000)
            audio.onended = () => { clearTimeout(timeout); resolve() }
            audio.onerror = () => { clearTimeout(timeout); reject(Error('Falha de áudio')) }
          })
          results.push({ id: entry.id, duration: audio.duration, played: audio.currentTime, passed: audio.currentTime > 0 })
        } catch (error) { results.push({ id: entry.id, passed: false, error: String(error) }) }
        finally { audio.pause(); audio.removeAttribute('src'); audio.load() }
      }
    }))
    return results
  }, items)
  writeFileSync(join(out, 'audio-edge.json'), JSON.stringify(results, null, 2) + '\n')
  const passed = results.filter(r => r.passed).length
  console.log(`${passed}/${items.length} áudios reproduzidos no Edge.`)
  if (passed !== items.length) process.exitCode = 1
} finally { await browser.close(); rmSync(temp, { recursive: true, force: true }) }
