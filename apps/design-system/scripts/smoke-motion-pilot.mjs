import { loadEnvFile } from 'node:process'
import { chromium } from 'playwright'
import sharp from 'sharp'
import JSZip from 'jszip'
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'

// Executa jobs reais na audiência piloto. Requer autorização de publicação.
if (process.argv[2] !== '--confirm-production') throw Error('Informe --confirm-production, arquivo de ambiente, mídia e diretório de saída.')
const [, , , envFile, mediaDirArg, outArg] = process.argv
if (!envFile || !mediaDirArg || !outArg) throw Error('Argumentos incompletos.')
loadEnvFile(resolve(envFile))
const base = 'https://design.rotadeataque.com.br'
const mediaDir = resolve(mediaDirArg), out = resolve(outArg)
await mkdir(out, { recursive: true })
const image = join(out, 'midia-piloto.png')
await sharp({ create: { width: 720, height: 1280, channels: 3, background: '#a03322' } }).png().toFile(image)
const credentials = Object.values(JSON.parse(process.env.MOTION_PILOT_CREDENTIALS ?? '{}'))
assert.ok(process.env.DESIGN_API_PASSWORD && credentials.length >= 2)
const browser = await chromium.launch({ channel: 'msedge', headless: true })
const evidence = { base, startedAt: new Date().toISOString(), checks: {}, jobs: [] }
async function login(token, viewport) {
  const context = await browser.newContext({ viewport, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] })
  const auth = await context.request.post(base + '/api/auth/login', { data: { password: process.env.DESIGN_API_PASSWORD } })
  assert.equal(auth.status(), 200)
  const csrf = (await context.cookies()).find(c => c.name === 'rda_design_csrf')?.value
  assert.ok(csrf)
  const headers = { 'X-CSRF-Token': csrf }
  assert.equal((await context.request.get(base + '/api/motion/catalog')).status(), 403)
  assert.equal((await context.request.post(base + '/api/motion/pilot', { headers, data: { token: 'invalid' } })).status(), 403)
  assert.equal((await context.request.post(base + '/api/motion/pilot', { headers, data: { token } })).status(), 200)
  return { context, headers }
}
try {
  const a = await login(credentials[0], { width: 1440, height: 900 })
  const b = await login(credentials[1], { width: 390, height: 844 })
  const page = await a.context.newPage()
  await page.addInitScript(() => {
    const create = URL.createObjectURL.bind(URL)
    URL.createObjectURL = blob => { window.__motionDownload = blob; return create(blob) }
  })
  const saveDownload = async (download, path) => {
    try { await download.saveAs(path) } catch {
      const data = await page.evaluate(() => new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result).split(',')[1])
        reader.onerror = reject
        reader.readAsDataURL(window.__motionDownload)
      }))
      await writeFile(path, Buffer.from(data, 'base64'))
      evidence.checks.browserDownloadFallback = true
    }
  }
  await page.goto(base + '/biblioteca/motion')
  await page.locator('article').first().waitFor({ timeout: 60000 })
  await page.screenshot({ path: join(out, 'galeria-desktop.png') })
  await page.getByLabel('Buscar recursos').fill('Transições')
  const accented = await page.locator('article').count()
  await page.getByLabel('Buscar recursos').fill('transicoes')
  assert.equal(await page.locator('article').count(), accented)
  await page.getByLabel('Buscar recursos').fill('')
  await page.getByLabel('Categoria').selectOption({ index: 1 })
  await page.getByLabel('Categoria').selectOption('')
  await page.getByLabel('Ordenação').selectOption('nome')
  await page.getByRole('button', { name: 'Favoritar', exact: true }).first().click()
  await page.reload()
  await page.getByRole('button', { name: 'Favoritos', exact: true }).click()
  assert.equal(await page.locator('article').count(), 1)
  const mobile = await b.context.newPage()
  await mobile.goto(base + '/biblioteca/motion')
  await mobile.locator('article').first().waitFor()
  await mobile.screenshot({ path: join(out, 'galeria-celular.png') })
  await page.goto(base + '/biblioteca/motion/rota-template-urgente-plantao')
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Adicionar ao próximo vídeo' }).waitFor()
  await dialog.getByRole('button', { name: 'Cena 1' }).waitFor({ timeout: 30000 })
  await dialog.getByRole('button', { name: 'Reproduzir' }).click()
  await dialog.getByRole('button', { name: 'Cena 2' }).click()
  await dialog.getByRole('button', { name: 'Pausar' }).click()
  await page.screenshot({ path: join(out, 'editor-desktop.png') })
  await dialog.getByLabel('Identificação').fill('Teste piloto Motion')
  await dialog.getByLabel('Gravação principal ou imagem').setInputFiles(image)
  await dialog.getByLabel('Narração local (WAV/MP3/M4A)').setInputFiles(join(mediaDir, 'voz.wav'))
  await dialog.getByLabel('palavras-final.json (da edição final)').setInputFiles(join(mediaDir, 'palavras.json'))
  await dialog.getByText(/midia\/.*\.json/).waitFor()
  await dialog.getByRole('button', { name: 'Adicionar ao próximo vídeo' }).click()
  await page.getByRole('dialog', { name: 'Próximo vídeo' }).waitFor()
  await page.screenshot({ path: join(out, 'selecao-desktop.png') })
  const copied = []
  for (const provider of ['Codex', 'Claude']) {
    await page.getByRole('button', { name: `Copiar pedido para o ${provider}` }).click()
    const prompt = await page.evaluate(() => navigator.clipboard.readText())
    copied.push(JSON.parse(prompt.slice(prompt.indexOf('{'))))
  }
  const jsonEvent = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Exportar seleção' }).click()
  await saveDownload(await jsonEvent, join(out, 'proximo-video.json'))
  const selection = JSON.parse(await readFile(join(out, 'proximo-video.json'), 'utf8'))
  assert.deepEqual(copied[0], selection); assert.deepEqual(copied[1], selection)
  const zipEvent = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Exportar ZIP com mídia' }).click()
  await saveDownload(await zipEvent, join(out, 'proximo-video.zip'))
  const zip = await JSZip.loadAsync(await readFile(join(out, 'proximo-video.zip')))
  assert.ok(zip.file('proximo-video.json'))
  for (const value of Object.values(selection.items[0].params)) if (typeof value === 'string' && value.startsWith('midia/')) assert.ok(zip.file(value))
  const responseEvent = page.waitForResponse(r => r.url().endsWith('/api/motion/jobs') && r.request().method() === 'POST', { timeout: 120000 })
  await page.getByRole('button', { name: 'Renderizar MP4' }).click()
  const response = await responseEvent
  assert.equal(response.status(), 201)
  const submitted = response.request().postDataJSON()
  assert.deepEqual(submitted.selection, selection)
  const first = await response.json()
  evidence.jobs.push(first.id)
  assert.equal((await b.context.request.get(base + `/api/motion/jobs/${first.id}`)).status(), 404)
  assert.equal((await b.context.request.get(base + `/api/motion/jobs/${first.id}/download`)).status(), 404)
  const duplicateKey = crypto.randomUUID()
  const postJob = (body, key) => a.context.request.post(base + '/api/motion/jobs', { headers: { ...a.headers, 'Idempotency-Key': key }, data: body })
  const duplicateBody = { ...submitted, selection: { ...submitted.selection, items: submitted.selection.items.map(i => ({ ...i, params: { ...i.params, demo: 'Teste duplicidade piloto' } })) } }
  const duplicate1 = await postJob(duplicateBody, duplicateKey), duplicate2 = await postJob(duplicateBody, duplicateKey)
  assert.equal(duplicate1.status(), 201); assert.equal(duplicate2.status(), 201)
  const duplicateId = (await duplicate1.json()).id
  assert.equal((await duplicate2.json()).id, duplicateId)
  const cancel = await a.context.request.post(base + `/api/motion/jobs/${duplicateId}/cancel`, { headers: a.headers })
  assert.equal(cancel.status(), 200)
  evidence.checks.duplicateAndCancel = true
  const missing = await postJob({ ...submitted, assets: {} }, crypto.randomUUID())
  assert.equal(missing.status(), 400)
  const catalog = await (await a.context.request.get(base + '/api/motion/catalog')).json()
  const sfx = catalog.items.find(item => item.renderer === 'ffmpeg')
  assert.ok(sfx, 'A publicação precisa de um SFX autorizado para este teste.')
  for (const id of ['rota-template-edital-lupa', 'rota-template-plataforma-tour']) {
    const detail = await (await a.context.request.get(base + '/api/motion/catalog/' + id)).json()
    const params = Object.fromEntries(Object.entries(detail.item.parameters).map(([key, rule]) => [key, rule.default]))
    params.media = selection.items[0].params.media
    const next = { ...selection, items: [{ id, order: 1, params }] }
    if (id === 'rota-template-edital-lupa') {
      const audio = await (await a.context.request.get(base + '/api/motion/catalog/' + sfx.id)).json()
      next.items.push({ id: sfx.id, order: 2, params: Object.fromEntries(Object.entries(audio.item.parameters).map(([key, rule]) => [key, rule.default])) })
    }
    const assets = { [params.media]: submitted.assets[params.media] }
    const result = await postJob({ selection: next, assets }, crypto.randomUUID())
    assert.equal(result.status(), 201)
    evidence.jobs.push((await result.json()).id)
  }
  for (const id of evidence.jobs) {
    let job
    const deadline = Date.now() + 30 * 60 * 1000
    while (Date.now() < deadline) {
      const response = await a.context.request.get(base + `/api/motion/jobs/${id}`)
      assert.equal(response.status(), 200)
      job = await response.json()
      if (['ready', 'failed', 'canceled'].includes(job.status)) break
      await new Promise(resolve => setTimeout(resolve, 10000))
    }
    assert.equal(job?.status, 'ready', `Job ${id} terminou em ${job?.status}: ${job?.error ?? ''}`)
    for (const format of job.result?.captions ? ['mp4', 'srt', 'vtt'] : ['mp4']) {
      const file = await a.context.request.get(base + `/api/motion/jobs/${id}/download?format=${format}`)
      assert.equal(file.status(), 200)
      await writeFile(join(out, `${id}.${format}`), await file.body())
    }
  }
  evidence.checks = { ...evidence.checks, accentSearch: true, favoritesReload: true, clipboardMatches: true,
    zipRelativePaths: true, crossPilotIsolation: true, missingMediaRejected: true, threeRenders: true }
} finally {
  await writeFile(join(out, 'resultado-piloto.json'), JSON.stringify(evidence, null, 2))
  await browser.close()
}
