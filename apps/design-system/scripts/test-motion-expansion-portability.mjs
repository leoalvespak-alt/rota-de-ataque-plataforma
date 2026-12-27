import { chromium } from 'playwright'
import sharp from 'sharp'
import { spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

if (!process.argv[2]) throw Error('Informe a pasta da release preparada.')
const release=resolve(process.argv[2]), cli=join(release,'scripts/library.mjs')
const catalog=JSON.parse(readFileSync(join(release,'library/catalog.json'),'utf8'))
const out=resolve(process.argv[3] ?? join(tmpdir(),'rota-motion-portability'))
mkdirSync(join(out,'midia'),{recursive:true})
const image=join(out,'midia','demo.png')
await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500"><rect width="800" height="500" fill="#224b61"/><circle cx="400" cy="250" r="160" fill="#e7b45c"/><text x="30" y="70" fill="white" font-size="40">Mídia original de teste</text></svg>')).png().toFile(image)
const item=catalog.items.find(i=>i.expansion && i.level==='L5')
const defaults=i=>Object.fromEntries(Object.entries(i.parameters).map(([k,v])=>[k,v.default]))
const run=(args,ok=true)=>{const r=spawnSync(process.execPath,[cli,...args],{encoding:'utf8'}); if((r.status===0)!==ok) throw Error(r.stderr||r.stdout||String(r.status)); return r.stdout+r.stderr}
const browser=await chromium.launch({headless:true,channel:process.env.MOTION_BROWSER_CHANNEL||'msedge',args:['--allow-file-access-from-files']})
const results=[]
try {
  for(const [aspect,dims] of Object.entries({'9:16':[1080,1920],'16:9':[1920,1080],'4:5':[1080,1350],'1:1':[1080,1080]})) {
    const params={...defaults(item),duration:8,media:'midia/demo.png',title1:'Texto editado para o teste'}
    const selection={catalogVersion:catalog.version,aspect,renderer:'hyperframes',items:[{id:item.id,order:1,params}]}
    const name=aspect.replace(':','-'), input=join(out,`${name}.json`), project=join(out,`project-${name}`)
    writeFileSync(input,JSON.stringify(selection,null,2)+'\n')
    run(['validate',input,out]); run(['prepare',input,project,out])
    const page=await browser.newPage({viewport:{width:640,height:640}}), errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.goto(pathToFileURL(join(project,'index.html')).href)
    const state=await page.evaluate(()=>{
      window.__timelines.main.pause(1,false)
      const host=document.querySelector('#main'), title=host.querySelector('.exp-pane .exp-title'), media=host.querySelector('.exp-user-media img')
      return {width:host.offsetWidth,height:host.offsetHeight,duration:window.__timelines.main.duration(),title:title?.textContent,media:!!media,aspect:window.ROTA_ASPECT}
    })
    if(errors.length||state.width!==dims[0]||state.height!==dims[1]||state.duration!==8||!state.media||state.title!==params.title1||state.aspect!==aspect) throw Error(JSON.stringify({state,errors}))
    await page.close(); results.push({aspect,...state})
    const bad=join(out,`missing-${name}.json`)
    writeFileSync(bad,JSON.stringify({...selection,items:[{...selection.items[0],params:{...params,media:'midia/ausente.png'}}]}))
    run(['validate',bad,out],false)
  }
  const legacy=catalog.items.find(i=>!i.expansion&&i.kind==='template')
  for(const version of ['1.0.0','1.1.0']) {
    const input=join(out,`legacy-${version}.json`)
    writeFileSync(input,JSON.stringify({catalogVersion:version,aspect:'9:16',renderer:'hyperframes',items:[{id:legacy.id,order:1,params:defaults(legacy)}]}))
    run(['validate',input,out]); results.push({legacy:version,id:legacy.id})
  }
} finally {await browser.close()}
writeFileSync(join(out,'portability-report.json'),JSON.stringify({passed:results.length,results},null,2)+'\n')
console.log(`Portabilidade conferida em ${results.length} casos. ${out}`)
