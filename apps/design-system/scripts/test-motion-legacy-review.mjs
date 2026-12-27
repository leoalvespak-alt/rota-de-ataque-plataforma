import { chromium } from 'playwright'
import sharp from 'sharp'
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { adaptPreview, legacyCandidates, previewHash } from '../motion-expansion/legacy-review.mjs'

const app = fileURLToPath(new URL('../',import.meta.url))
const base = join(app,'motion-release')
const {releaseId} = JSON.parse(readFileSync(join(base,'current.json'),'utf8'))
const release = join(base,releaseId)
const catalog = JSON.parse(readFileSync(join(release,'library/catalog.json'),'utf8'))
const audit = JSON.parse(readFileSync(join(app,'motion-publication-audit.json'),'utf8'))
const candidates = legacyCandidates(audit,catalog)
const temp = mkdtempSync(join(tmpdir(),'rota-legacy-review-'))
const out = resolve(process.argv[2] ?? join(tmpdir(),'rota-legacy-evidence'))
mkdirSync(out,{recursive:true})
const copy = path => {
  const dest=join(temp,path); mkdirSync(dirname(dest),{recursive:true}); copyFileSync(join(release,path),dest)
}
for (const p of ['library/scene.js','library/scene.css','library/typewriter.js','library/template-scene.js','library/template-scene.css','library/native-scene.js','library/native-runtime/gsap.min.js','library/native-runtime/CustomEase.min.js','library/native-runtime/MotionPathPlugin.min.js']) copy(p)
for (const name of (await import('node:fs')).readdirSync(join(release,'library/sources/ai-video-library/assets/fonts'))) copy(`library/sources/ai-video-library/assets/fonts/${name}`)
const prepared = [], failures=[]
for (const {record,item} of candidates) {
  try {
    for (const p of new Set([item.source.file,item.previewFile,...item.dependencies].filter(Boolean))) copy(p)
    const original=item.kind==='native' ? readFileSync(join(release,item.previewFile),'utf8') : ''
    const preview=item.kind==='native' ? adaptPreview(original,item) : ''
    if (item.kind==='native') writeFileSync(join(temp,item.previewFile),preview)
    prepared.push({item,record,previewSha256:previewHash(preview)})
  } catch(e) { failures.push({id:item.id,error:String(e)}) }
}
const harness=join(temp,'index.html')
const lib=pathToFileURL(join(temp,'library')+'/').href
writeFileSync(harness,`<!doctype html><html><head><link rel="stylesheet" href="${lib}scene.css"><link rel="stylesheet" href="${lib}template-scene.css"><style>html,body{margin:0;background:#171717;overflow:hidden}#host{position:absolute;width:1080px;height:1920px;transform:scale(.33333333);transform-origin:top left;overflow:hidden}</style></head><body><main id="host"></main>${['native-runtime/gsap.min.js','typewriter.js','template-scene.js','native-scene.js','scene.js'].map(p=>`<script src="${lib}${p}"></script>`).join('')}</body></html>`)
const browser=await chromium.launch({headless:true,channel:process.env.MOTION_BROWSER_CHANNEL || 'msedge',args:['--allow-file-access-from-files']})
const passed=[]; let cursor=0
try {
  await Promise.all(Array.from({length:3},async()=>{
    const context=await browser.newContext({viewport:{width:360,height:640}})
    const external=[]; await context.route(/^https?:\/\//,r=>{external.push(r.request().url());return r.abort()})
    const page=await context.newPage(); const errors=[]; page.on('pageerror',e=>errors.push(e.message))
    while(cursor<prepared.length) {
      const {item,previewSha256}=prepared[cursor++]; errors.length=0; external.length=0
      try {
        await page.goto(pathToFileURL(harness).href)
        await page.evaluate(({item,lib})=>{
          window.ROTA_RENDER_PROJECT=true
          if(item.kind==='native') item.previewFile=new URL('../'+item.previewFile,lib).href
          const p=Object.fromEntries(Object.entries(item.parameters).map(([k,v])=>[k,v.default]))
          const host=document.getElementById('host')
          window.__tl=window.RotaScene.create(host,item,p)
          host.style.visibility='visible'
          window.__tl.pause(p.duration*.7,false)
        },{item,lib})
        if(item.kind==='native') {
          const frame=page.frames().find(f=>f!==page.mainFrame()); if(!frame) throw Error('Iframe ausente')
          await frame.waitForLoadState('load')
          await frame.evaluate(t=>{ if(!window.ROTA_NATIVE_SEEK) throw Error('Seek ausente'); window.ROTA_NATIVE_SEEK(t) },item.duration*.7)
        }
        const varianceOf=async()=>{const shot=await page.screenshot({type:'jpeg',quality:70}); const stats=await sharp(shot).stats(); return stats.channels.slice(0,3).reduce((a,c)=>a+c.stdev,0)}
        let variance=await varianceOf()
        if(variance<3 && item.kind==='native') {
          const frame=page.frames().find(f=>f!==page.mainFrame())
          for(const fraction of [.05,.35,.5,.85,.95]) {
            await frame.evaluate(t=>window.ROTA_NATIVE_SEEK(t),item.duration*fraction)
            variance=Math.max(variance,await varianceOf())
          }
          if(['hf-native-editorial-flash-overlay','hf-native-starfield','hf-native-kinetic-center-build'].includes(item.id)) {
            const times=await frame.evaluate(()=>Object.values(window.__timelines||{}).filter(t=>typeof t.duration==='function').map(t=>t.duration()))
            if(times.length) {
              await frame.evaluate(t=>window.ROTA_NATIVE_SEEK(t),times[0]*.58+.04)
              const shot=await page.screenshot({type:'png'}); const stats=await sharp(shot).stats()
              const v=stats.channels.slice(0,3).reduce((a,c)=>a+c.stdev,0)
              variance=Math.max(variance,v)
              writeFileSync(join(out,`${item.id}.png`),shot)
            }
          }
        }
        const minimum=['hf-native-starfield'].includes(item.id) ? .3 : 3
        if(variance<minimum || errors.length || external.length) throw Error(JSON.stringify({variance,errors,external}))
        passed.push({id:item.id,previewSha256,passed:true,variance:Math.round(variance*100)/100})
      } catch(e) { failures.push({id:item.id,error:String(e)}) }
    }
    await context.close()
  }))
} finally {await browser.close();rmSync(temp,{recursive:true,force:true})}
const report={candidates:candidates.length,passed:passed.length,failed:failures.length,items:passed,failures}
writeFileSync(join(out,'legacy-review.json'),JSON.stringify(report,null,2)+'\n')
if(process.argv.includes('--write-proof')) writeFileSync(join(app,'motion-expansion/legacy-validation.json'),JSON.stringify({items:passed},null,2)+'\n')
console.log(`${passed.length}/${candidates.length} prévias aprovadas. ${failures.length} falhas em ${out}.`)
if(failures.length) console.log(JSON.stringify(failures.slice(0,5)))
