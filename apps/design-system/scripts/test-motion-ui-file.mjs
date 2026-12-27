import { build } from 'esbuild'
import { compile } from '@tailwindcss/node'
import { Scanner } from '@tailwindcss/oxide'
import { chromium } from 'playwright'
import sharp from 'sharp'
import JSZip from 'jszip'
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

// Interface real com API simulada em file://. Não inicia servidor nem acessa contas.
const app = fileURLToPath(new URL('../', import.meta.url))
const out = resolve(process.argv[2] ?? '../../artifacts/motion-validation/ui-file')
mkdirSync(out, { recursive: true })
const ownMedia = join(out, 'midia-teste.png')
await sharp({ create: { width: 360, height: 640, channels: 3, background: '#a03322' } }).png().toFile(ownMedia)
const stage = process.env.MOTION_EXPANSION_RUNTIME
const audit = JSON.parse(readFileSync(stage ? join(stage,'expansion-audit.json') : join(app, 'motion-publication-audit.json'), 'utf8'))
const raw = JSON.parse(readFileSync(stage ? join(stage,audit.releaseId,'library/catalog.json') : join(app, 'motion-release', audit.releaseId, 'library/catalog.json'), 'utf8'))
const allowed = new Set(audit.items.filter(i => i.decision === 'allow').map(i => i.id))
const catalog = { ...raw, releaseId: audit.releaseId, items: raw.items.filter(i => allowed.has(i.id)),
  presets: raw.presets.filter(p => p.items.every(i => allowed.has(i.id))) }
const index = { ...catalog, presets: catalog.presets.map(p => ({ ...p, catalogVersion: catalog.version })),
  items: catalog.items.map(i => ({ id: i.id, name: i.name, category: i.category, kind: i.kind, renderer: i.renderer,
    aspects: i.aspects, duration: i.duration, description: i.description, tags: i.tags,
    previewVerified: i.previewVerified, level:i.level, family:i.family, style:i.style, source:{label:i.source.label,license:i.source.license},
    ...(i.renderer !== 'ffmpeg' ? { posterFile: i.posterFile ?? `generated/${i.id}.webp` } : {}) })) }
const entry = `import React from 'react'; import {createRoot} from 'react-dom/client';
import {HashRouter, Routes, Route} from 'react-router-dom';
import {MotionLibraryView} from './src/features/motion-library/MotionLibraryView';
createRoot(document.getElementById('root')).render(<HashRouter><Routes>
<Route path="/biblioteca/motion" element={<MotionLibraryView/>}/>
<Route path="/biblioteca/motion/:id" element={<MotionLibraryView/>}/></Routes></HashRouter>);`
await build({ stdin: { contents: entry, resolveDir: app, loader: 'tsx' }, bundle: true, platform: 'browser',
  outfile: join(out, 'ui.js'), jsx: 'automatic', alias: { '@': join(app, 'src') },
  define: { 'import.meta.env': '{}', 'process.env.NODE_ENV': '"test"' } })
const compiler = await compile(readFileSync(join(app, 'src/index.css'), 'utf8'), { base: app, onDependency() {} })
const scanner = new Scanner({ sources: [{ base: app, pattern: 'src/features/motion-library/**/*.tsx', negated: false }] })
writeFileSync(join(out, 'ui.css'), compiler.build(scanner.scan()))
const html = `<!doctype html><html data-ui-theme="dark"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="ui.css"></head><body><div id="root"></div><script src="ui.js"></script></body></html>`
writeFileSync(join(out, 'index.html'), html)
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--allow-file-access-from-files'] })
const results = []
const installMock = async (context, preview = false) => {
  await context.addInitScript(({ index, catalog, assetBase, preview }) => {
      const resolveAsset = value => String(value).startsWith('/motion-assets/') ? assetBase + String(value).slice('/motion-assets/'.length) : value
      const original = Element.prototype.setAttribute
      Element.prototype.setAttribute = function (key, value) {
        if (key === 'src') value = resolveAsset(value)
        return original.call(this, key, value)
      }
      const src = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src')
      Object.defineProperty(HTMLImageElement.prototype, 'src', { ...src, set(value) { src.set.call(this, resolveAsset(value)) } })
      window.fetch = async input => {
        const url = String(input)
        if (url.endsWith('/motion/catalog')) return Response.json(index)
        if (url.endsWith('/motion/capabilities')) return Response.json({ preview, render: false, remotion: false })
        const id = decodeURIComponent(url.split('/motion/catalog/')[1] ?? '')
        const item = catalog.items.find(i => i.id === id)
        return item ? Response.json({ item }) : Response.json({ error: 'Recurso ausente.' }, { status: 404 })
      }
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async text => {
        if (window.__denyClipboard) throw Error('Bloqueada'); window.__clip = text
      } } })
  }, { index, catalog, preview, assetBase: pathToFileURL((process.env.MOTION_EXPANSION_PUBLIC ? join(process.env.MOTION_EXPANSION_PUBLIC,'assets') : join(app,'public/motion-assets')) + '/').href })
}
try {
  for (const viewport of [{ name: 'desktop', width: 1440, height: 900 }, { name: 'celular', width: 390, height: 844 }]) {
    const context = await browser.newContext({ viewport, acceptDownloads: true })
    await installMock(context)
    const page = await context.newPage()
    const url = pathToFileURL(join(out, 'index.html')).href
    await page.goto(url + '#/biblioteca/motion')
    await page.getByRole('heading', { name: 'Biblioteca Motion' }).waitFor()
    await page.locator('article').first().waitFor()
    await page.waitForFunction(() => { const image = document.querySelector('article img'); return image?.complete && image.naturalWidth > 0 })
    await page.screenshot({ path: join(out, `galeria-${viewport.name}.png`) })
    if (viewport.name === 'desktop') {
      for (const [label, value] of [['Nível','L5'],['Estilo','paper'],['Licença','MIT'],['Proporção','16:9']])
        await page.getByLabel(label, { exact:true }).selectOption(value)
      await page.waitForFunction(() => { const image = document.querySelector('article img'); return image?.complete && image.naturalWidth > 0 })
      const expanded = catalog.items.find(item => item.expansion && item.level === 'L5' && item.style === 'paper')
      assert.ok(expanded)
      await page.goto(url + `#/biblioteca/motion/${expanded.id}`)
      await page.getByRole('button', { name:'Adicionar ao próximo vídeo' }).click()
      const next = page.getByRole('dialog', { name:'Próximo vídeo' })
      await next.getByLabel('Proporção do vídeo').selectOption('16:9')
      await next.getByRole('button', { name:'Limpar seleção' }).click()
      await next.getByRole('button', { name:'Fechar' }).click()
    }
    await page.getByLabel('Buscar recursos').fill('transicoes')
    const normalized = text => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    const count = catalog.items.filter(item => normalized([item.name, item.description, item.category, item.source.label, ...item.tags].join(' ')).includes('transicoes')).length
    assert.ok(count > 0 && count < catalog.items.length)
    await page.getByText(`${count} de ${catalog.items.length} recursos`).waitFor()
    await page.getByLabel('Buscar recursos').fill('Transições')
    await page.getByText(`${count} de ${catalog.items.length} recursos`).waitFor()
    assert.ok(await page.locator('article').count() > 0)
    await page.getByLabel('Ordenação').selectOption('nome')
    await page.getByLabel('Categoria').selectOption({ index: 1 })
    await page.getByLabel('Categoria').selectOption('')
    await page.getByLabel('Buscar recursos').fill('')
    await page.getByRole('button', { name: 'Favoritar', exact: true }).first().click()
    await page.reload()
    await page.getByRole('button', { name: 'Favoritos', exact: true }).click()
    await page.waitForFunction(() => document.querySelectorAll('article').length === 1)
    assert.equal(await page.locator('article').count(), 1)
    await page.getByRole('button', { name: 'Favoritos', exact: true }).click()
    const id = 'rota-template-urgente-plantao'
    await page.goto(url + `#/biblioteca/motion/${id}`)
    await page.getByRole('button', { name: 'Adicionar ao próximo vídeo' }).waitFor()
    await page.getByText('Envie a narração já editada.', { exact: false }).waitFor()
    await page.screenshot({ path: join(out, `editor-${viewport.name}.png`) })
    const dialog = page.getByRole('dialog')
    const text = dialog.locator('input[type=text]').first()
    if (await text.count()) await text.fill('Teste Motion')
    const color = dialog.locator('input[type=color]').first()
    if (await color.count()) await color.fill('#a03322')
    const media = dialog.locator('input[type=file]').first()
    if (await media.count()) await media.setInputFiles(ownMedia)
    await page.getByRole('button', { name: 'Adicionar ao próximo vídeo' }).click()
    await page.getByRole('dialog', { name: 'Próximo vídeo' }).waitFor()
    await page.waitForFunction(() => {
      const item = JSON.parse(localStorage.getItem('rota-design-motion-draft-v1') ?? '{}').items?.[0]
      return item?.params?.demo === 'Teste Motion' && item.params.accent === '#a03322' && item.params.media?.startsWith('midia/')
    }, undefined, { timeout: 10000 }).catch(async error => {
      console.error('Rascunho após edição:', await page.evaluate(() => localStorage.getItem('rota-design-motion-draft-v1')))
      throw error
    })
    for (const value of catalog.presets.map(p => p.id)) await page.getByRole('dialog').getByRole('combobox').first().selectOption(value)
    await page.getByRole('button', { name: 'Limpar seleção' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Fechar' }).click()
    await page.goto(url + `#/biblioteca/motion/${id}`)
    await page.getByRole('button', { name: 'Adicionar ao próximo vídeo' }).waitFor()
    await page.getByRole('dialog').locator('input[type=file]').first().setInputFiles(ownMedia)
    await page.getByRole('button', { name: 'Adicionar ao próximo vídeo' }).click()
    await page.getByRole('button', { name: 'Duplicar' }).click()
    await page.getByRole('button', { name: 'Descer' }).first().click()
    await page.screenshot({ path: join(out, `selecao-${viewport.name}.png`) })
    let copied = []
    for (const provider of ['Codex', 'Claude']) {
      await page.getByRole('button', { name: `Copiar pedido para o ${provider}` }).click()
      copied.push(await page.evaluate(() => JSON.parse(window.__clip.slice(window.__clip.indexOf('{')))))
    }
    const downloadPromise = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Exportar seleção' }).click()
    const download = await downloadPromise
    const file = join(out, `proximo-video-${viewport.name}.json`)
    await download.saveAs(file)
    const selection = JSON.parse(readFileSync(file, 'utf8'))
    assert.deepEqual(copied[0], selection); assert.deepEqual(copied[1], selection)
    const zipPromise = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Exportar ZIP com mídia' }).click()
    const zipPath = join(out, `proximo-video-${viewport.name}.zip`)
    await (await zipPromise).saveAs(zipPath)
    const zip = await JSZip.loadAsync(readFileSync(zipPath))
    const paths = selection.items.flatMap(item => Object.values(item.params)).filter(value => typeof value === 'string' && value.startsWith('midia/'))
    assert.ok(paths.length && paths.every(path => zip.file(path)))
    await page.evaluate(() => { window.__denyClipboard = true })
    await page.getByRole('button', { name: 'Copiar pedido para o Codex' }).click()
    assert.ok(await page.getByLabel('Pedido para copiar').isVisible())
    const fresh = await browser.newContext({ viewport, acceptDownloads: true })
    await installMock(fresh)
    const other = await fresh.newPage()
    await other.goto(url + '#/biblioteca/motion')
    await other.getByRole('button', { name: /Próximo vídeo/ }).click()
    await other.getByLabel('Importar JSON ou ZIP').setInputFiles(file)
    await other.getByText(/Mídia ausente neste navegador/).waitFor()
    const incomplete = new JSZip()
    incomplete.file('proximo-video.json', JSON.stringify(selection))
    await other.getByLabel('Importar JSON ou ZIP').setInputFiles({ name: 'incompleto.zip', mimeType: 'application/zip', buffer: await incomplete.generateAsync({ type: 'nodebuffer' }) })
    await other.getByText(/Mídia ausente no ZIP/).waitFor()
    const invalid = { ...selection, renderer: 'incompatível', items: selection.items.map(item => ({ ...item,
      params: Object.fromEntries(Object.entries(item.params).map(([key, value]) => [key, typeof value === 'string' && value.startsWith('midia/') ? '' : value])) })) }
    await other.getByLabel('Importar JSON ou ZIP').setInputFiles({ name: 'invalido.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(invalid)) })
    await other.getByText(/Motor inválido/).waitFor()
    await other.getByLabel('Importar JSON ou ZIP').setInputFiles(zipPath)
    await other.getByText('Seleção importada.').waitFor()
    const restored = other.waitForEvent('download')
    await other.getByRole('button', { name: 'Exportar seleção' }).click()
    const restoredPath = join(out, `restaurado-${viewport.name}.json`)
    await (await restored).saveAs(restoredPath)
    assert.deepEqual(JSON.parse(readFileSync(restoredPath, 'utf8')), selection)
    const held = audit.items.find(item => item.decision === 'pending').id
    const old = { ...selection, catalogVersion: '1.0.0', items: selection.items.map((item, index) => index ? item : { ...item, id: held }) }
    await other.getByLabel('Importar JSON ou ZIP').setInputFiles({ name: 'antigo-retido.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(old)) })
    await other.getByText(/indisponível nesta publicação/).waitFor()
    old.items = selection.items
    await other.getByLabel('Importar JSON ou ZIP').setInputFiles({ name: 'antigo.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(old)) })
    await other.getByText('Seleção importada.').waitFor()
    await fresh.close()
    results.push({ viewport: viewport.name, status: 'passed', items: selection.items.length, api: 'simulada', browser: 'Edge headless' })
    await context.close()
  }
  const failure = await browser.newContext()
  await installMock(failure, true)
  await failure.route('https://motion-preview.rotadeataque.com.br/**', route => route.fulfill({ status: 503, contentType: 'text/html', body: 'Prévia indisponível' }))
  const page = await failure.newPage()
  await page.goto(pathToFileURL(join(out, 'index.html')).href + '#/biblioteca/motion/rota-template-urgente-plantao')
  await page.getByText(/A prévia não pôde ser carregada/).waitFor({ timeout: 25000 })
  await page.getByRole('button', { name: 'Adicionar ao próximo vídeo' }).click()
  await page.getByRole('dialog', { name: 'Próximo vídeo' }).waitFor()
  results.push({ viewport: 'falha de prévia', status: 'passed', api: 'simulada', browser: 'Edge headless' })
  await failure.close()
} finally { await browser.close() }
writeFileSync(join(out, 'resultados.json'), JSON.stringify(results, null, 2) + '\n')
console.log(JSON.stringify(results))
