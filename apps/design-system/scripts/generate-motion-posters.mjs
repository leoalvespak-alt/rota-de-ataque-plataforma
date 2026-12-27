import { chromium } from 'playwright'
import sharp from 'sharp'
import { readFileSync, mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'

// Lê a galeria local do Motion Studio diretamente por file://, sem servidor.
if (!process.argv[2]) throw Error('Informe a pasta do Motion Studio.')
const source = resolve(process.argv[2])
const app = fileURLToPath(new URL('../', import.meta.url))
const catalog = JSON.parse(readFileSync(join(source, 'library/catalog.json'), 'utf8'))
const output = join(app, 'scripts/motion-preview/posters')
mkdirSync(output, { recursive: true })
const browser = await chromium.launch({ headless: true, args: ['--allow-file-access-from-files'] })
try {
  const page = await browser.newPage({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 1 })
  for (const item of catalog.items.filter(i => !i.posterFile && i.renderer !== 'ffmpeg')) {
    const url = pathToFileURL(join(source, 'library/preview.html'))
    url.searchParams.set('id', item.id)
    await page.goto(url.href, { waitUntil: 'load' })
    await page.addStyleTag({ content: '#run{display:none!important}' })
    await page.evaluate(() => document.fonts.ready)
    const screenshot = await page.locator('#frame').screenshot()
    await sharp(screenshot).resize({ width: 540 }).webp({ quality: 82 }).toFile(join(output, `${item.id}.webp`))
    console.log(item.id)
  }
} finally { await browser.close() }
