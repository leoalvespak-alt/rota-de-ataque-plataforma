import { chromium } from 'playwright'
import sharp from 'sharp'
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

// Exercita o código de cena por file://, sem iniciar servidor de testes.
const app = fileURLToPath(new URL('../', import.meta.url))
const base = join(app, 'motion-release')
const { releaseId } = JSON.parse(readFileSync(join(base, 'current.json'), 'utf8'))
const release = process.env.MOTION_TEST_STAGE
  ? join(resolve(process.env.MOTION_TEST_STAGE), 'runtime', releaseId) : join(base, releaseId)
const catalog = JSON.parse(readFileSync(join(release, 'library/catalog.json'), 'utf8'))
const out = resolve(process.argv[2] ?? join(app, '../../artifacts/motion-validation'))
mkdirSync(out, { recursive: true })
const temp = mkdtempSync(join(tmpdir(), 'rota-motion-preview-'))
const lib = pathToFileURL(join(release, 'library') + '/').href
const html = `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="${lib}scene.css"><link rel="stylesheet" href="${lib}template-scene.css"><style>html,body{margin:0;overflow:hidden;background:#171717}#host{position:absolute;width:1080px;height:1920px;transform-origin:top left;transform:scale(var(--scale, .3333333));overflow:hidden}</style></head><body><main id="host"></main>${['native-runtime/gsap.min.js','typewriter.js','template-scene.js','native-scene.js','scene.js'].map(p => `<script src="${lib}${p}"></script>`).join('')}</body></html>`
const harness = join(temp, 'preview.html')
writeFileSync(harness, html)
const browser = await chromium.launch({ headless: true, ...(process.env.MOTION_BROWSER_CHANNEL ? { channel: process.env.MOTION_BROWSER_CHANNEL } : {}), args: ['--allow-file-access-from-files'] })
const results = []
const samples = new Set(catalog.items.filter(i => i.kind === 'template').map(i => i.id))
const items = catalog.items.filter(i => i.renderer !== 'ffmpeg' && (!process.env.MOTION_TEMPLATE_ONLY || i.kind === 'template'))
let cursor = 0
try {
  await Promise.all(Array.from({ length: 4 }, async () => {
    const context = await browser.newContext({ viewport: { width: 360, height: 640 } })
    await context.route(/^https?:\/\//, route => route.abort())
    const page = await context.newPage()
    let errors = [], failed = []
    page.on('pageerror', error => errors.push(error.message.slice(0, 180)))
    page.on('requestfailed', request => failed.push(request.url().split('?')[0]))
    while (cursor < items.length) {
      const item = items[cursor++]
      errors = []; failed = []
      try {
        await page.goto(pathToFileURL(harness).href, { waitUntil: 'load', timeout: 15000 })
        const state = await page.evaluate(async ({ item, lib }) => {
          const params = Object.fromEntries(Object.entries(item.parameters).map(([k, v]) => [k, v.default]))
          window.ROTA_RENDER_PROJECT = true
          // O adaptador nativo resolve os caminhos relativos a esta página.
          const host = document.getElementById('host')
          if (item.kind === 'native') {
            item.previewFile = new URL('../' + item.previewFile, lib).href
          }
          const timeline = window.RotaScene.create(host, item, params)
          window.__testTimeline = timeline
          host.style.visibility = 'visible'
          timeline.pause(params.duration * .7)
          await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
          return { duration: timeline.duration(), frames: host.querySelectorAll('iframe').length, nodes: host.querySelectorAll('*').length }
        }, { item, lib })
        if (state.frames) {
          const frame = page.frames().find(f => f !== page.mainFrame())
          if (frame) {
            await frame.waitForLoadState('load', { timeout: 10000 })
            state.nativeTimeline = await frame.evaluate(time => {
              window.ROTA_NATIVE_SEEK?.(time)
              return Object.values(window.__timelines || {}).filter(t => t && typeof t.seek === 'function').length + document.getAnimations().length
            }, item.duration * .7)
          }
        }
        const shot = await page.screenshot({ type: 'png' })
        const stats = await sharp(shot).stats()
        const variance = stats.channels.slice(0, 3).reduce((sum, c) => sum + c.stdev, 0)
        const result = { id: item.id, category: item.category, source: item.source.label, ...state,
          variance: Math.round(variance * 100) / 100, errors: [...new Set(errors)], failed: [...new Set(failed)] }
        result.passed = state.duration > 0 && state.nodes > 0 && (!state.frames || state.nativeTimeline > 0) && variance > 3 && !result.errors.length && !result.failed.length
        results.push(result)
        if (samples.has(item.id)) {
          writeFileSync(join(out, `${item.id}.png`), shot)
          if (process.env.MOTION_TEMPLATE_ONLY) {
            await page.evaluate(() => { window.__testTimeline.play(0); return true })
            await page.waitForTimeout(150)
            result.playTime = await page.evaluate(() => { const t = window.__testTimeline.time(); window.__testTimeline.pause(); return t })
            let offset = 0
            result.scenes = []
            for (const [index, scene] of item.scenes.entries()) {
              const time = offset + scene.duration * .5
              await page.evaluate(t => { window.__testTimeline.pause(t); return true }, time)
              const png = await page.screenshot({ type: 'png' })
              writeFileSync(join(out, `${item.id}-cena-${index + 1}.png`), png)
              result.scenes.push({ id: scene.id, time })
              offset += scene.duration
            }
            result.passed &&= result.playTime > 0 && result.scenes.length === 4
          }
        }
      } catch (error) {
        results.push({ id: item.id, category: item.category, source: item.source.label, passed: false, errors: [String(error).slice(0, 180)], failed })
      }
    }
    await context.close()
  }))
} finally {
  await browser.close()
  rmSync(temp, { recursive: true, force: true })
}
results.sort((a, b) => a.id.localeCompare(b.id))
writeFileSync(join(out, 'preview-file-results.json'), JSON.stringify({ releaseId, method: `file:// RotaScene, ${process.env.MOTION_BROWSER_CHANNEL ?? 'Chromium'}, 360x640, external network blocked`, results }, null, 2) + '\n')
console.log(`${results.filter(r => r.passed).length}/${results.length} prévias passaram na verificação automática.`)
