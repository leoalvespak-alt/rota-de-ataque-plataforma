"""Provide Rota demo compositions for independently licensed Hyper Motion kits."""
import json
from pathlib import Path
import os
import subprocess

ROOT=Path(__file__).resolve().parents[1]
LIB=ROOT/"library"
SOURCES=LIB/"sources"
def read(path):return json.loads(path.read_text(encoding="utf-8-sig"))
def write(path,value):path.write_text(json.dumps(value,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
def rel(p):return p.relative_to(ROOT).as_posix()
items=read(LIB/"import-candidates.json")
records=read(LIB/"import-inventory.json")
rev=read(SOURCES/"revisions.json")["hyper-motion"]
common='''<meta charset="utf-8"><style>html,body{margin:0;width:1080px;height:1920px;overflow:hidden;background:#171717;color:#f4f1eb;font:600 70px Arial,sans-serif}*{box-sizing:border-box}h1{font-size:126px;margin:0}p{font-size:45px}strong{color:#c1121f;font-size:170px}.card{background:#eee9df;color:#171717;padding:50px;border:10px solid #c1121f}</style>
<script>window.ROTA_NATIVE_PARAMS=JSON.parse(new URLSearchParams(location.search).get("config")||"{}");window.__timelines={};</script>'''
bridge='''<script>
window.ROTA_NATIVE_SEEK=t=>{for(const tl of Object.values(window.__timelines))tl.pause().seek(Math.min(t,tl.duration()),false);window.ROTA_NATIVE_TIME=t};
addEventListener("message",e=>{if(e.source===parent&&e.data?.type==="rota-seek")window.ROTA_NATIVE_SEEK(Number(e.data.time)||0)});
window.ROTA_NATIVE_SEEK(0);
</script>'''
recipes=[
("camera","Câmera editorial com três enquadramentos","Transições","camera.mjs","mountCamera",
'''<main id="world" style="position:absolute;width:2250px;height:1850px;background:#171717"><article class="card" data-cam="title" style="position:absolute;left:130px;top:130px;width:940px;height:650px"><small>ROTA • DEMO</small><h1 id="title"></h1><p>Movimento pelo painel</p></article><article class="card" data-cam="data" style="position:absolute;left:1280px;top:500px;width:750px;height:740px"><p>VAGAS SIMULADAS</p><strong id="number"></strong><p>Concurso de exemplo</p></article><article class="card" data-cam="close" style="position:absolute;left:300px;top:1300px;width:1000px;height:350px"><h1>CONFIRA</h1><p>Leia o documento</p></article></main>''',
'''const options={title:"EDITAL PUBLICADO",number:"120",...window.ROTA_NATIVE_PARAMS};document.getElementById("title").textContent=options.title;document.getElementById("number").textContent=options.number;const tl=gsap.timeline({paused:true});RotaKit.mountCamera(document.getElementById("world"),{width:1080,height:1920,duration:6,stops:[{at:0,look:"title",fill:.82},{at:2,look:"data",fill:.82,cut:true},{at:4,look:"close",fill:.85,move:.7}],life:{amount:3,seed:2}}).attach(tl,0);tl.set({}, {}, 6);window.__timelines.main=tl;window.ROTA_NATIVE_DEFAULTS=options;'''),
("finish","Acabamento de filme, grão e impacto","Fundos","finish.mjs","mountFinish",
'''<main id="root" style="position:absolute;inset:0"><div data-finish style="position:absolute;inset:0;background:linear-gradient(150deg,#40161b,#101010);display:grid;place-items:center"><div style="margin:100px"><p>ROTA • DEMO</p><h1 id="text"></h1><strong>01</strong><p>ACABAMENTO DE FILME</p></div></div></main>''',
'''const options={text:"FOCO NO DADO",grain:.12,vignette:.35,...window.ROTA_NATIVE_PARAMS};document.getElementById("text").textContent=options.text;const tl=gsap.timeline({paused:true});RotaKit.mountFinish(document.getElementById("root"),{width:1080,height:1920,fps:30,duration:6,seed:3,grain:options.grain,vignette:options.vignette,flashes:[{t:1,frames:2,kind:"white"},{t:4,frames:1,kind:"black"}],shakes:[{t:2,d:.25,amp:.012},{t:4.5,d:.25,amp:.02}],hits:[2,3,4.5]}).attach(tl,0);tl.set({}, {}, 6);window.__timelines.main=tl;window.ROTA_NATIVE_DEFAULTS=options;''')
]
for name,title,cat,module,export,markup,code in recipes:
 folder=SOURCES/"hyper-motion/components"/name
 source=folder/module
 if not source.exists():continue
 itemid="hm-native-"+name
 bundle=folder/"rota-kit.bundle.js"
 subprocess.run(["node","-e","require('esbuild').buildSync({entryPoints:[process.argv[1]],bundle:true,format:'iife',globalName:'RotaKit',outfile:process.argv[2]})",str(source),str(bundle)],cwd=ROOT,check=True)
 gsap=LIB/"native-runtime/gsap.min.js"
 gsap_path=Path(os.path.relpath(gsap,folder)).as_posix()
 wrapper=folder/("rota-"+name+".html")
 wrapper.write_text(f'<!doctype html><html><head>{common}<script src="{gsap_path}"></script><script src="{bundle.name}"></script></head><body>{markup}<script>{code}</script>{bridge}</body></html>',encoding="utf-8")
 deps=[rel(f) for f in folder.rglob("*") if f.is_file()]+[rel(gsap)]
 item=dict(id=itemid,name=title,category=cat,kind="native",renderer="hyperframes",source=dict(label="Hyper Motion",repository=rev["repository"],revision=rev["revision"],license="MIT",file=rel(source),upstreamPath=source.relative_to(SOURCES/"hyper-motion").as_posix()),description="Demo Rota montada com a API original do kit Hyper Motion.",tags=[name,"motion","câmera","efeito"],aspects=["9:16"],nativeAspect="9:16",nativeSize=[1080,1920],duration=6,previewFile=rel(wrapper),renderFile=rel(wrapper),dependencies=deps,parameters={"duration":dict(type="number",label="Duração (s)",default=6,min=.5,max=60),"nativeConfig":dict(type="json",label="Campos originais (JSON)",default="{}",maxLength=40000)})
 items=[x for x in items if x["id"]!=itemid]+[item]
 for row in records:
  if row["source"]=="Hyper Motion" and row["upstreamId"]==name and row["path"]=="catalog.json":row.update(status="candidate",id=itemid,reason="Aguardando teste de prévia")
write(LIB/"import-candidates.json",items)
write(LIB/"import-inventory.json",records)
print("Kits Hyper Motion preparados")
