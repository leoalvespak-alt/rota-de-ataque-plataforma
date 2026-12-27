import { chromium } from 'playwright'
import sharp from 'sharp'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, mkdirSync, readFileSync, writeFileSync, mkdtempSync, rmSync, statfsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

if(!process.argv[2]||!process.argv[3]) throw Error('Informe a release e uma pasta nova fora do repositório.')
const release=resolve(process.argv[2]), out=resolve(process.argv[3]), cli=join(release,'scripts/library.mjs')
const catalog=JSON.parse(readFileSync(join(release,'library/catalog.json'),'utf8'))
const temp=mkdtempSync(join(tmpdir(),'rota-motion-demos-'))
mkdirSync(out,{recursive:true}); mkdirSync(join(out,'midia'),{recursive:true})
for (const path of [out,temp]) {
  const disk=statfsSync(path), available=disk.bavail*disk.bsize
  if (available < 1024 ** 3) throw Error(`Espaço livre insuficiente em ${path}: ${available} bytes.`)
}
const browser=await chromium.launch({headless:true,channel:process.env.MOTION_BROWSER_CHANNEL||'msedge',args:['--allow-file-access-from-files']})
const dimensions={'9:16':[1080,1920],'16:9':[1920,1080],'4:5':[1080,1350],'1:1':[1080,1080]}
const jobs=[['news',0,'noticia','9:16'],['news',1,'compilacao','16:9'],['compare',0,'cargos','4:5'],['mapping',0,'mapa','16:9'],
  ['lesson',0,'juridica','9:16'],['lesson',1,'matematica','16:9'],['question',0,'questao','9:16'],['study',0,'estudo','4:5'],
  ['humor',0,'humor','1:1'],['story',0,'jornada','9:16'],['promotion',0,'divulgacao','9:16'],['feature',0,'funcionalidade','1:1'],
  ['tutorial',0,'tutorial','9:16'],['interview',0,'entrevista','9:16'],['lesson',2,'aula-longa','16:9']]
const defaults=i=>Object.fromEntries(Object.entries(i.parameters).map(([k,v])=>[k,v.default]))
async function encode(page, frames, fps, output, audio=true) {
  const args=['-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate',String(fps),'-vcodec','mjpeg','-i','pipe:0']
  if(audio) args.push('-f','lavfi','-i',`aevalsrc=0.08*sin(2*PI*660*t)*lt(mod(t\\,2)\\,0.12):s=48000`)
  args.push('-c:v','libx264','-preset','fast','-crf','18','-pix_fmt','yuv420p','-r',String(fps))
  if(audio) args.push('-c:a','aac','-b:a','192k','-shortest')
  args.push('-movflags','+faststart',output)
  const ff=spawn('ffmpeg',args,{stdio:['pipe','ignore','pipe']}); let error=''
  ff.stderr.on('data',b=>error+=b.toString()); const done=once(ff,'close')
  ff.stdin.on('error',()=>{})
  try {
    for(let f=0;f<frames;f++) {
      await page.evaluate(async t=>{
        window.__timelines.main.seek(t,false)
        await Promise.all([...document.querySelectorAll('video')].filter(v=>v.seeking).map(v=>new Promise(resolve=>{
          v.addEventListener('seeked',resolve,{once:true}); setTimeout(resolve,500)
        })))
      },f/fps)
      const image=await page.screenshot({type:'jpeg',quality:96,animations:'disabled'})
      if(!ff.stdin.write(image)) await once(ff.stdin,'drain')
    }
    ff.stdin.end()
    const [code]=await done; if(code!==0) throw Error(error||`FFmpeg ${code}`)
  } catch(e) {ff.kill();throw e}
}
const only=process.env.MOTION_DEMO_ONLY
const report=only && existsSync(join(out,'relatorio.json')) ? JSON.parse(readFileSync(join(out,'relatorio.json'),'utf8')) : []
try {
  // Gravação de tela de uma interface de demonstração criada para este teste.
  const screenHtml=join(temp,'screen.html')
  writeFileSync(screenHtml,`<!doctype html><html><style>body{margin:0;background:#17212b;color:#eee;font:28px Arial}aside{width:230px;height:720px;background:#243442;padding:32px;box-sizing:border-box}main{position:absolute;left:270px;top:50px;width:900px}button{background:#b92532;color:white;padding:16px;border:0;font:inherit}article{padding:26px;background:#283846;margin:20px 0;border-left:6px solid #b92532}i{position:absolute;width:20px;height:20px;background:white;border:3px solid #222;border-radius:50%;z-index:5}</style><aside>ROTA<br><br>Estudos<br>Plano<br>Revisão</aside><main><small>AMBIENTE SIMULADO</small><h1>Plano de estudos</h1><article>Disciplina<br>Direito Administrativo</article><article>Tempo diário<br>45 minutos</article><button>Salvar plano</button><p id="status"></p></main><i id="cursor"></i><script>window.__timelines={main:{seek(t){let c=document.querySelector('i');c.style.left=(300+600*Math.min(1,t/5))+'px';c.style.top=(200+310*Math.min(1,t/5))+'px';document.querySelector('#status').textContent=t>5?'Plano salvo':''}}}</script></html>`)
  if (!only || !existsSync(join(out,'midia','tela-simulada.mp4'))) {
    const screen=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1})
    await screen.goto(pathToFileURL(screenHtml).href)
    await encode(screen,180,30,join(out,'midia','tela-simulada.mp4'),false); await screen.close()
  }
  for(const [index,[family,n,name,aspect]] of jobs.entries()) {
    if (only && only !== name) continue
    const item=catalog.items.filter(i=>i.expansion&&i.level==='L5'&&i.family===family)[n]
    if(!item) throw Error(`Template ausente: ${family}/${n}`)
    const duration=name==='aula-longa'?45:8, params={...defaults(item),duration}
    if(['feature','tutorial'].includes(family)) params.screenMedia='midia/tela-simulada.mp4'
    const chapters = [
      ['Revisão espaçada','Recuperar antes de reler','Observe o que consegue lembrar sem consultar.','Registre os pontos esquecidos.','Exemplo: um conceito jurídico.'],
      ['Agenda de revisão','Distribua as sessões','Marque uma revisão curta para o dia seguinte.','Aumente o intervalo quando acertar.','Ajuste o calendário à rotina.'],
      ['Prática de recuperação','Responda antes de conferir','Tente explicar o conceito em voz alta.','Compare a resposta com a fonte.','Anote a dúvida que permaneceu.'],
      ['Ajuste do plano','Use os resultados','Separe os erros por assunto.','Antecipe os temas esquecidos.','Reserve a próxima sessão.'],
    ]
    const items=name==='aula-longa' ? chapters.map(([chapter,...beats],i)=>({id:item.id,order:i+1,params:{...params,
      ...Object.fromEntries(beats.map((beat,k)=>[`title${k+1}`,beat])),
      ...Object.fromEntries(beats.map((beat,k)=>[`body${k+1}`,`${chapter} · exemplo didático. Adapte à sua rotina.`])),
      ...Object.fromEntries(beats.map((beat,k)=>[`caption${k+1}`,beat])) }})) : [{id:item.id,order:1,params}]
    const selection={catalogVersion:catalog.version,aspect,renderer:'hyperframes',items}
    const stem=`${String(index+1).padStart(2,'0')}-${name}`, input=join(out,`${stem}.json`), project=join(temp,stem)
    writeFileSync(input,JSON.stringify(selection,null,2)+'\n')
    for(const args of [['validate',input,out],['prepare',input,project,out]]) execFileSync(process.execPath,[cli,...args],{stdio:'pipe'})
    const [width,height]=dimensions[aspect], page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1})
    await page.goto(pathToFileURL(join(project,'index.html')).href,{waitUntil:'load'})
    await page.evaluate(()=>document.fonts.ready)
    const video=join(out,`${stem}.mp4`); await encode(page,Math.round(duration*items.length*30),30,video); await page.close()
    const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-show_streams','-show_format','-of','json',video],{encoding:'utf8'}))
    const stream=probe.streams.find(s=>s.codec_type==='video')
    if(stream?.width!==width||stream?.height!==height||!probe.streams.some(s=>s.codec_type==='audio')) throw Error(`MP4 inválido: ${stem}`)
    writeFileSync(join(out,`${stem}.ffprobe.json`),JSON.stringify(probe,null,2)+'\n')
    const file=`${stem}.mp4`, previous=report.findIndex(row=>row.file===file)
    if (previous>=0) report.splice(previous,1)
    report.push({file,id:item.id,aspect,duration:items.length*duration,video:stream.codec_name,audio:probe.streams.find(s=>s.codec_type==='audio').codec_name})
    console.log(`Concluído ${stem}`)
    writeFileSync(join(out,'relatorio.json'),JSON.stringify(report,null,2)+'\n')
  }
} finally {await browser.close();rmSync(temp,{recursive:true,force:true})}
