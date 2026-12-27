import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, readdirSync, statSync, statfsSync, existsSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createExpansion, verifiedExpansion } from '../motion-expansion/build.mjs'
import { reviewedAudit } from '../motion-expansion/legacy-review.mjs'

const app=fileURLToPath(new URL('../',import.meta.url)), root=join(app,'motion-release')
const {releaseId}=JSON.parse(readFileSync(join(root,'current.json'),'utf8')), release=join(root,releaseId)
const base=JSON.parse(readFileSync(join(release,'library/catalog.json'),'utf8'))
const original=JSON.parse(readFileSync(join(app,'motion-publication-audit.json'),'utf8'))
const audit=reviewedAudit(app,original,base,release), exp=createExpansion(app,base,releaseId)
verifiedExpansion(app,exp)
const records=[...audit.items,...exp.additions.map(i=>({id:i.id,source:'Rota Motion Studio',category:i.category,decision:'allow',previewAutomated:true}))]
const group={}
for(const item of records) {
  const key=`${item.source} | ${item.category}`
  const g=group[key]??={found:0,allowed:0,projected:0,previewValidated:0,pending:0}
  g.found++; if(item.decision==='allow'){g.allowed++;g.projected++;if(item.previewAutomated)g.previewValidated++}else g.pending++
}
const measure=(dir, skipDependencies=false)=>{
  let files=0,bytes=0,uniqueBytes=0; const seen=new Set(), categories={}
  const category=path=>/node_modules\//.test(path)?'dependencies':/\.(webp|avif)$/i.test(path)?'thumbnails':
    /\.(ttf|otf|woff2?)$/i.test(path)?'fonts':/\.(mp3|wav|png|jpe?g|svg|mp4|webm)$/i.test(path)?'assets':
    /\.(json|jsonl)$/i.test(path)?'indexesAndManifests':/\.(js|mjs|cjs|css|html|jsx|tsx?)$/i.test(path)?'code':'other'
  const walk=p=>{for(const e of readdirSync(p,{withFileTypes:true})){
    const q=join(p,e.name), path=relative(dir,q).replaceAll('\\','/')
    if(skipDependencies && e.name==='node_modules') continue
    if(e.isDirectory())walk(q)
    else if(e.isFile()){
      const s=statSync(q), group=categories[category(path)]??={files:0,logicalBytes:0}
      files++;bytes+=s.size;group.files++;group.logicalBytes+=s.size
      const id=`${s.dev}:${s.ino}`;if(!seen.has(id)){seen.add(id);uniqueBytes+=s.size}
    }
  }}
  walk(dir);return {files,logicalBytes:bytes,uniqueFileBytes:uniqueBytes,categories}
}
let git
try { git=execFileSync('git',['count-objects','-v'],{cwd:join(app,'../..'),encoding:'utf8'}).trim().split('\n').map(l=>l.trim()) } catch {}
const report={releaseId:exp.releaseId,catalogSha256:exp.catalogSha256,base:base.items.length,additions:exp.additions.length,
  total:records.length,allowed:records.filter(i=>i.decision==='allow').length,pending:records.filter(i=>i.decision!=='allow').length,
  levels:Object.fromEntries(['L3','L4','L5'].map(l=>[l,exp.additions.filter(i=>i.level===l).length])),
  bySourceAndCategory:group,storage:{baseline:measure(release,true),expansionSource:measure(join(app,'motion-expansion')),git},
  note:'Projeção local. Renderizações e aceite piloto são registrados separadamente.'}
for(const [label,path] of [['runtimeStage',process.argv[2]],['publicStage',process.argv[3]]]) if(path && existsSync(resolve(path))) {
  report.storage[label]=measure(resolve(path),true)
}
if(process.argv[2] && existsSync(resolve(process.argv[2]))) {
  const dependencies=join(resolve(process.argv[2]),exp.releaseId,'node_modules')
  if(existsSync(dependencies)) report.storage.installedRuntimeDependencies=measure(dependencies)
  const disk=statfsSync(resolve(process.argv[2]))
  report.storage.availableDiskBytes=disk.bavail*disk.bsize
}
const json=JSON.stringify(report,null,2)+'\n'
if(process.argv.includes('--write-doc')) writeFileSync(join(app,'../../docs/motion-expansao-inventario.json'),json)
console.log(json)
