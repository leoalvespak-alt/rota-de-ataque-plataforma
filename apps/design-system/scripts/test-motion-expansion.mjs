import { chromium } from 'playwright'
import sharp from 'sharp'
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createExpansion } from '../motion-expansion/build.mjs'

const app = fileURLToPath(new URL('../', import.meta.url))
const base = join(app, 'motion-release')
const { releaseId } = JSON.parse(readFileSync(join(base, 'current.json'), 'utf8'))
const release = join(base, releaseId)
const catalog = JSON.parse(readFileSync(join(release, 'library/catalog.json'), 'utf8'))
const exp = createExpansion(app, catalog, releaseId)
const out = resolve(process.argv[2] ?? join(tmpdir(), 'rota-motion-expansion-evidence'))
mkdirSync(out, { recursive:true })
const temp = mkdtempSync(join(tmpdir(), 'rota-motion-expansion-'))
const lib = pathToFileURL(join(release, 'library') + '/').href
const source = pathToFileURL(join(app, 'motion-expansion') + '/').href
const css = readFileSync(join(app,'motion-expansion/scene.css'),'utf8').replaceAll('./brand/', `${lib}brand/`)
const harness = join(temp, 'index.html')
writeFileSync(harness, `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style><style>html,body{margin:0;overflow:hidden;background:#171717}#host{position:absolute;overflow:hidden;transform-origin:top left;transform:scale(.3333333333)}</style></head><body><main id="host"></main><script src="${lib}native-runtime/gsap.min.js"></script><script src="${source}scene.js"></script></body></html>`)
const browser = await chromium.launch({ headless:true, channel:process.env.MOTION_BROWSER_CHANNEL || 'msedge', args:['--allow-file-access-from-files'] })
const aspects = {'9:16':[1080,1920],'16:9':[1920,1080],'4:5':[1080,1350],'1:1':[1080,1080]}
const failures = [], samples = [], results = []
const templates = exp.additions.filter(i => i.level === 'L5')
const sampleIds = new Set([...new Set(templates.map(i => i.family))].map(f => templates.find(i => i.family === f).id).concat(templates[75].id, templates[200].id))
let cursor = 0
try {
  await Promise.all(Array.from({length:4}, async () => {
    const context = await browser.newContext({ viewport:{width:640,height:640} })
    await context.route(/^https?:\/\//, route => route.abort())
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    await page.goto(pathToFileURL(harness).href)
    await page.evaluate(() => document.fonts.ready)
    while (cursor < exp.additions.length) {
      const item = exp.additions[cursor++]
      errors.length = 0
      try {
        const tested = item.level === 'L5' ? Object.entries(aspects) : [Object.entries(aspects)[0]]
        const checks = []
        for (const [aspect, dims] of tested) {
          const result = await page.evaluate(({item,aspect,dims}) => {
            window.__tl?.kill()
            const host = document.getElementById('host')
            host.replaceChildren(); host.style.width = dims[0]+'px'; host.style.height = dims[1]+'px'
            window.ROTA_ASPECT = aspect
            const params = Object.fromEntries(Object.entries(item.parameters).map(([k,v]) => [k,v.default]))
            const tl = window.RotaExpansion.create(host,item,params)
            window.__tl = tl
            const scenes = []
            let offset = 0
            for (const scene of item.scenes) {
              const time = offset + params.duration * scene.duration / item.scenes.reduce((a,s)=>a+s.duration,0) / 2
              tl.pause(time, false)
              const visible = [...host.querySelectorAll('.exp-pane')].filter(p => getComputedStyle(p).visibility === 'visible' && Number(getComputedStyle(p).opacity) > .5)
              const title = visible[0]?.querySelector('.exp-title')?.textContent
              const bounds = visible[0]?.querySelector('.exp-content')?.getBoundingClientRect()
              const outer = host.getBoundingClientRect()
              const children = [...(visible[0]?.querySelectorAll('.exp-title,.exp-body,.exp-art') ?? [])].map(e=>e.getBoundingClientRect())
              scenes.push({title, visible:visible.length, inside:!!bounds && bounds.bottom <= outer.bottom + 1 && children.every(b=>b.top >= outer.top-1 && b.bottom <= outer.bottom+1 && b.right <= outer.right+1)})
              offset += params.duration * scene.duration / item.scenes.reduce((a,s)=>a+s.duration,0)
            }
            tl.pause(params.duration*.12, false)
            return {duration:tl.duration(), scenes}
          }, {item,aspect,dims})
          checks.push({aspect,...result})
          if (result.scenes.some(s => s.visible !== 1 || !s.title || !s.inside) || Math.abs(result.duration-item.parameters.duration.default) > .05) throw Error(`Cena inválida em ${aspect}`)
        }
        if (errors.length) throw Error(errors.join('; '))
        results.push({id:item.id, checks:checks.length, scenes:item.scenes.length})
        if (sampleIds.has(item.id)) {
          await page.evaluate(({item}) => {
            const host = document.getElementById('host'); host.replaceChildren(); host.style.width='1080px'; host.style.height='1920px'
            window.ROTA_ASPECT='9:16'
            const p=Object.fromEntries(Object.entries(item.parameters).map(([k,v])=>[k,v.default]))
            window.__tl=window.RotaExpansion.create(host,item,p); window.__tl.pause(p.duration*.12,false)
          }, {item})
          const shot = await page.screenshot({clip:{x:0,y:0,width:360,height:640}})
          const filename = `${item.family}-${samples.length}.png`
          writeFileSync(join(out,filename),shot); samples.push({file:filename, id:item.id})
        }
      } catch (e) { failures.push({id:item.id,error:String(e)}) }
    }
    await context.close()
  }))
} finally { await browser.close(); rmSync(temp,{recursive:true,force:true}) }
if (samples.length) {
  const thumbs = await Promise.all(samples.map(async (s,i) => ({input:await sharp(join(out,s.file)).resize(180,320).png().toBuffer(),left:(i%5)*180,top:Math.floor(i/5)*320})))
  await sharp({create:{width:900,height:Math.ceil(samples.length/5)*320,channels:3,background:'#171717'}}).composite(thumbs).png().toFile(join(out,'contact-sheet.png'))
}
const report = {catalogSha256:exp.catalogSha256,rendererSha:exp.rendererSha,passed:results.length,failed:failures.length,
  counts:{L5:300,L3:600,L4:250}, aspects:Object.keys(aspects), samples, failures}
writeFileSync(join(out,'validation-report.json'),JSON.stringify(report,null,2)+'\n')
if (failures.length) { console.error(JSON.stringify(failures.slice(0,8))); process.exitCode=1 }
else if (process.argv.includes('--write-proof')) writeFileSync(join(app,'motion-expansion/validation.json'),JSON.stringify({catalogSha256:exp.catalogSha256,rendererSha:exp.rendererSha,passed:results.length,failed:0,aspects:Object.keys(aspects)},null,2)+'\n')
console.log(`${results.length} aprovados, ${failures.length} falhas. Evidências em ${out}`)
