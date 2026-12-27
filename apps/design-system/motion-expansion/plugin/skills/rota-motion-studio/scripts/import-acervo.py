"""Inventory pinned indexes and prepare compatible, local native compositions.

The originals stay intact. Generated wrappers replace only preview hosting, the
runtime path and optional configuration injection. QA promotes working items.
"""
import collections
import hashlib
import html
import json
import os
from pathlib import Path
import re
import shutil
import subprocess

ROOT=Path(__file__).resolve().parents[1]
LIB=ROOT/"library"
SOURCES=LIB/"sources"
def read(path): return json.loads(path.read_text(encoding="utf-8-sig"))
def save(path,value): path.write_text(json.dumps(value,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
def rel(path): return path.relative_to(ROOT).as_posix()
def relative(path, base): return Path(os.path.relpath(path,base)).as_posix()
BASE=read(LIB/"catalog-base.json")
REVISIONS=read(SOURCES/"revisions.json")
BASE_PATHS={(i["source"]["repository"],i["source"]["upstreamPath"]):i["id"] for i in BASE["items"]}
LABELS={"ai-video-library":"AI Video Library","hyperframes":"HyperFrames","hyper-motion":"Hyper Motion"}
CATS={"hook":"Ganchos visuais","words":"Tipografia animada","transition":"Transições","number":"Gráficos e números","list":"Gráficos e números","compare":"Gráficos e números","proof":"Ganchos visuais","screen":"Gráficos e números","object":"Ganchos visuais","people":"Ganchos visuais","time":"Gráficos e números","ending":"Ganchos visuais","captions":"Legendas","themes":"Temas","backgrounds":"Fundos","assets":"Fundos","sfx":"Efeitos sonoros","music":"Música"}
BRIDGE=r'''
<script>
window.ROTA_NATIVE_SEEK=(time)=>{
  for(const tl of Object.values(window.__timelines||{})) if(tl && typeof tl.seek==="function") tl.pause().seek(Math.min(time,tl.duration()),false);
  for(const a of document.getAnimations()) {a.pause();a.currentTime=time*1000;}
  window.ROTA_NATIVE_TIME=time;
};
addEventListener("message",e=>{
  if(e.source===parent && e.data?.type==="rota-seek") window.ROTA_NATIVE_SEEK(Number(e.data.time)||0);
});
window.ROTA_NATIVE_SEEK(Number(new URLSearchParams(location.search).get("t")||0));
</script>
'''
HEADER=r'''
<script>
window.__timelines=window.__timelines||{};
window.ROTA_NATIVE_PARAMS=JSON.parse(new URLSearchParams(location.search).get("config")||"{}");
window.__hyperframes=window.__hyperframes||{};
window.__hyperframes.getVariables=()=>window.ROTA_NATIVE_PARAMS;
window.__hfGetVariables=()=>window.ROTA_NATIVE_PARAMS;
</script>
<style>html,body{margin:0;overflow:hidden;}body{background:#181818}*{box-sizing:border-box}</style>
'''
runtime=LIB/"native-runtime"
runtime.mkdir(exist_ok=True)
gsap=ROOT/"node_modules/gsap/dist"
for src in gsap.glob("*.min.js"):
    shutil.copyfile(src,runtime/src.name)
license_file=ROOT/"node_modules/gsap/LICENSE.md"
if license_file.exists():shutil.copyfile(license_file,runtime/"GSAP-LICENSE.md")

records=[]
candidates=[]
hashes={}
def source(key,path):
    r=REVISIONS[key]
    return dict(label=LABELS[key],repository=r["repository"],revision=r["revision"],license=r["license"],file=rel(SOURCES/key/path),upstreamPath=path)
def row(key,up_id,category,path,**info):
    record=dict(source=LABELS[key],upstreamId=up_id,category=category,path=path,status="pending",reason="",**info)
    records.append(record);return record
def existing(record,key,path):
    former=BASE_PATHS.get((REVISIONS[key]["repository"],path))
    # Theme records refer to preview.html; the original adapter referenced theme.css.
    if former is None and path=="themes/styles/redline/preview.html": former="avl-redline-theme"
    if former:
        record.update(status="imported",id=former,reason="ID existente preservado")
        return True
    return False
def category_hf(item):
    s=" ".join([item["name"],*item.get("tags",[])]).lower()
    if "caption" in s or "subtitle" in s:return "Legendas"
    if any(x in s for x in ("transition","wipe","dissolve","cut","glitch")):return "Transições"
    if any(x in s for x in ("background","ambient","aurora","gradient","particles")):return "Fundos"
    if any(x in s for x in ("chart","data","number","counter","stats","graph","table")):return "Gráficos e números"
    if any(x in s for x in ("typog","text","word","letter","title","typewriter")):return "Tipografia animada"
    return "Ganchos visuais"

def native(key,record,path,name,description,tags,category,default_duration=3,extra=None):
    src=SOURCES/key/path
    if not src.exists():record["reason"]="Arquivo ausente na revisão";return
    content=src.read_text(encoding="utf-8-sig") if src.suffix.lower() in (".html",".svg") else ""
    mounted_source = None
    mounted_dims = None
    mounted_duration = None
    if key=="hyperframes":
        if "data-composition-src" in content:
            # Standalone mount for a self-contained registry template. The
            # original registered demo remains available for HyperFrames Studio.
            candidate = src.with_name(record["upstreamId"]+".html")
            if not candidate.is_file() or candidate == src:
                record["reason"]="Subcomposição sem entrada local independente";return
            component = candidate.read_text(encoding="utf-8-sig")
            template = re.search(r"<template\b[^>]*>(.*?)</template>",component,re.I|re.S)
            if not template or "data-composition-src" in template.group(1):
                record["reason"]="Subcomposição exige múltiplas montagens";return
            if re.search(r"<(?:audio|video|img)\b",template.group(1),re.I):
                record["reason"]="Subcomposição usa mídia a substituir";return
            mounted_source = candidate
            mounted_dims = [int((re.search(r"data-"+a+r'=["\'](\d+)["\']',content) or re.search(r"(1920)" if a=="width" else r"(1080)","1920 1080")).group(1)) for a in ("width","height")]
            match = re.search(r'data-composition-duration=["\'](\d+(?:\.\d+)?)["\']',component)
            mounted_duration = float(match.group(1)) if match else None
            vars_match = re.search(r"data-composition-variables='(.*?)'",component,re.S)
            if vars_match and not (extra or {}).get("variables"):
                try: extra={**(extra or {}),"variables":json.loads(html.unescape(vars_match.group(1)))}
                except (ValueError,TypeError): pass
            content=f'<!doctype html><html><head><style>html,body{{width:{mounted_dims[0]}px;height:{mounted_dims[1]}px;position:relative}}</style><script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"></script></head><body>{template.group(1)}</body></html>'
        if re.search(r"<(?:audio|video|img)\b",content,re.I):record["reason"]="Mídia de demonstração exige autorização ou substituição";return
        if "__timelines" not in content:record["reason"]="Não declara timeline de reprodução";return
    if re.search(r'<script[^>]*type=["\']module',content,re.I):record["reason"]="Módulo adicional exige adaptação offline";return
    if re.search(r'<(?:audio|video)\b',content,re.I):record["reason"]="Mídia de demonstração exige substituição";return
    # A single source can occur in multiple indexes. IDs from previous release win.
    digest=hashlib.sha256(content.encode() if content else src.read_bytes()).hexdigest()
    if digest in hashes:record.update(status="duplicate",reason="Código idêntico a "+hashes[digest]);return
    itemid={"ai-video-library":"avl","hyperframes":"hf","hyper-motion":"hm"}[key]+"-native-"+record["upstreamId"]
    generated=src.with_name("rota-native-"+itemid+".html")
    deps={rel(mounted_source)} if mounted_source else set()
    dim=mounted_dims or ([1080,1920] if key!="hyperframes" else [1920,1080])
    if mounted_duration:default_duration=mounted_duration
    if src.suffix.lower() != ".html":
        content=f'<!doctype html><html><head><style>body{{background:#222;display:grid;place-items:center;height:100vh}}img{{max-width:90%;max-height:90%}}</style></head><body><img src="{html.escape(src.name)}"></body></html>'
    else:
        for i,attr in enumerate(("width","height")):
            m=re.search(r'data-'+attr+r'=["\'](\d+)["\']',content)
            if m:dim[i]=int(m.group(1))
        m=re.search(r'data-duration=["\'](\d+(?:\.\d+)?)["\']',content)
        if m:default_duration=float(m.group(1))
    default_duration=max(.5,min(120,float(default_duration or 4)))
    missing=[]
    def scripts(m):
        tag=m.group(0); url=m.group(1)
        base=url.split("?")[0].split("/")[-1]
        if base in ("embed.js","preview.js"):return ""
        if base in {"gsap.min.js","gsap.js"} or re.search(r"/gsap(?:@[^/]+)?(?:/dist)?/gsap\.min\.js",url):base="gsap.min.js"
        if base in {p.name for p in runtime.glob("*.min.js")}:
            f=runtime/base;deps.add(rel(f));return f'<script src="{relative(f,src.parent)}"></script>'
        if url.startswith(("https:","http:","//")):missing.append(url);return ""
        f=(src.parent/url).resolve()
        if not f.is_relative_to(SOURCES.resolve()) or not f.is_file():missing.append(url);return ""
        deps.add(rel(f));return tag
    content=re.sub(r'<script\b[^>]*\bsrc=["\']([^"\']+)["\'][^>]*>\s*</script>',scripts,content,flags=re.I)
    if missing:record["reason"]="Dependência JS não disponível localmente: "+", ".join(missing[:3]);return
    def links(m):
        url=m.group(1)
        if url.startswith(("https:","http:","//")):return ""
        f=(src.parent/url).resolve()
        if f.is_file() and f.is_relative_to(SOURCES.resolve()):deps.add(rel(f));return m.group(0)
        # Metadata, external fonts and missing stylesheet links do not get fetched.
        if url.endswith(".css"):missing.append(url)
        return ""
    content=re.sub(r'<link\b[^>]*\bhref=["\']([^"\']+)["\'][^>]*>',links,content,flags=re.I)
    if missing:record["reason"]="CSS ausente: "+", ".join(missing[:3]);return
    # Replace bundled font declarations whose respective license is not included.
    # Preserve source CSS, use local system fallback from the font stack in the demo.
    content=re.sub(r'@font-face\s*\{[^}]*\}', '',content,flags=re.I)
    if key=="ai-video-library":
        theme=((extra or {}).get("theme") or "").replace("theme-style-","")
        if not theme and (extra or {}).get("section")=="themes":theme=(extra or {}).get("slug","")
        if not theme and path.startswith("animations/components/"):theme=path.split("/")[2]
        folder=SOURCES/key/"themes/styles"/theme
        if theme and folder.is_dir():
            for f in folder.rglob("*"):
                if f.is_file() and not f.name.startswith("rota-native") and (f.suffix in (".css",".js",".json",".md") or "assets" in f.relative_to(folder).parts):
                    deps.add(rel(f))
        # theme helpers reference original generated artwork and local styles.
        for m in re.finditer(r'(?:src|href)=["\']([^"\']+)["\']',content,re.I):
            url=m.group(1); f=(src.parent/url).resolve()
            if f.is_file() and f.is_relative_to(SOURCES.resolve()):deps.add(rel(f))
        # Register CONFIG fields when the recipe uses a conventional declaration.
        content=re.sub(r'(\b(?:const|let)\s+CONFIG\s*=\s*\{.*?\n\s*\};)',r'\1\nwindow.ROTA_NATIVE_DEFAULTS=JSON.parse(JSON.stringify(CONFIG)); Object.assign(CONFIG,window.ROTA_NATIVE_PARAMS);',content,count=1,flags=re.S)
    if key=="hyperframes" and extra:
        variables=extra.get("variables",[])
        defaults={v["id"]:v["default"] for v in variables if "id" in v and "default" in v}
    else:defaults={}
    # Only use native code with paused controls; external access is blocked by CSP.
    header='<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'self\' file: \'unsafe-inline\' \'unsafe-eval\'; style-src \'self\' file: \'unsafe-inline\'; img-src \'self\' file: data:; font-src \'self\' file: data:; connect-src \'none\'; media-src \'none\'">'+HEADER
    content=re.sub(r'<head(?:\s[^>]*)?>',lambda m:m.group(0)+header,content,count=1,flags=re.I)
    if '<head' not in content.lower():content=header+content
    if "</body>" in content.lower():content=re.sub(r'</body>',lambda m:BRIDGE+m.group(0),content,count=1,flags=re.I)
    else:content+=BRIDGE
    generated.write_text(content,encoding="utf-8")
    aspect="9:16" if dim[0]<dim[1] else "16:9" if dim[0]>dim[1] else "1:1"
    item=dict(id=itemid,name=name,category=category,kind="native",renderer="hyperframes",
        source=source(key,path),description=description or name,tags=list(tags or []),aspects=["9:16"],nativeAspect=aspect,nativeSize=dim,
        duration=default_duration,previewFile=rel(generated),renderFile=rel(generated),dependencies=sorted(deps),
        parameters={"duration":dict(type="number",label="Duração (s)",default=default_duration,min=.5,max=120),
            "nativeConfig":dict(type="json",label="Configuração original (JSON)",default=json.dumps(defaults,ensure_ascii=False),maxLength=40000)})
    hashes[digest]=itemid
    record.update(status="candidate",id=itemid,reason="Aguardando teste de prévia")
    candidates.append(item)

avl=read(SOURCES/"ai-video-library/catalog.json")
for section,entries in avl["sections"].items():
    for entry in entries:
        cat=CATS.get(entry.get("type") or section,"Ganchos visuais")
        path=entry["path"]; rec=row("ai-video-library",entry["id"],cat,path)
        if existing(rec,"ai-video-library",path):continue
        if section=="music":rec["reason"]="Trilha musical fora do escopo de SFX";continue
        if section=="sfx":
            f=SOURCES/"ai-video-library"/path
            if not f.is_file() or entry.get("from")!="Synthesized":rec["reason"]="Áudio sem procedência de síntese";continue
            itemid="avl-"+entry["id"]
            item=dict(id=itemid,name=entry["title"],category=cat,kind="sfx",renderer="ffmpeg",source=source("ai-video-library",path),
                description=entry["desc"],tags=entry.get("tags",[]),aspects=["9:16"],duration=entry["dur"],
                previewFile=rel(f),renderFile=rel(f),dependencies=[],wave=entry.get("wave",[]),
                parameters={"volume":dict(type="number",label="Volume",default=.6,min=0,max=1)})
            rec.update(status="imported",reason="SFX sintetizado de origem MIT",id=itemid)
            candidates.append(item);continue
        native("ai-video-library",rec,path,entry["title"],entry.get("desc",""),entry.get("tags",[section]),cat,entry.get("dur",4),entry)

reg=read(SOURCES/"hyperframes/registry/registry.json")["items"]
official={(x["type"],x["name"]):x for x in read(SOURCES/"hyperframes/docs/public/catalog-index.json")}
for entry in reg:
    typ=entry["type"].split(":")[-1];name=entry["name"]
    prefix=f"registry/{typ}s/{name}/"
    manifest=SOURCES/"hyperframes"/prefix/"registry-item.json"
    meta=read(manifest) if manifest.is_file() else {}
    info=official.get((typ,name),{})
    cat=category_hf({**info,**meta,"name":name})
    origin=prefix+name+".html"
    rec=row("hyperframes",name,cat,origin)
    if existing(rec,"hyperframes",origin):continue
    path=prefix+("demo.html" if typ=="component" else name+".html")
    if typ=="example" and not (SOURCES/"hyperframes"/path).exists():path=prefix+"index.html"
    native("hyperframes",rec,path,meta.get("title",info.get("title",name)),meta.get("description",info.get("description","")),meta.get("tags",info.get("tags",[])),cat,meta.get("duration",4),meta)
    if rec["status"]=="candidate":
        item=candidates[-1]
        item["registryFile"]=rel(manifest) if manifest.exists() else None
        item["source"]=source("hyperframes",origin if (SOURCES/"hyperframes"/origin).exists() else path)
        if manifest.exists():item["dependencies"].append(rel(manifest))
        item["dependencies"].append(rel(SOURCES/"hyperframes"/path))
# Track each scene from the Hyper Motion index. Its mixed provenance includes a
# proprietary engine agreement specific to upstream; do not redistribute that.
hm=read(SOURCES/"hyper-motion/kit/source/lib/components/catalog.json")
for name,info in hm.items():
    rec=row("hyper-motion",name,category_hf({"name":name,"tags":[info.get("family","")]}),"kit/source/lib/components/catalog.json")
    if name=="typewriter":rec.update(status="imported",id="hm-typewriter",reason="Cronograma MIT existente")
    else:rec["reason"]="Kit compartilhado contém procedência mista (inclui Kinetic proprietário); revisão individual necessária"
for entry in read(SOURCES/"hyper-motion/catalog.json")["items"]:
    rec=row("hyper-motion",entry["name"],category_hf(entry),"catalog.json")
    if entry["name"]=="thinking-orbs":
        folder=SOURCES/"hyper-motion/components/thinking-orbs"
        source_file=folder/"thinking-orbs.html"
        # Bundle only this independently MIT licensed native Canvas runtime and its pinned dependencies.
        if source_file.exists():
            bundle=folder/"rota-orb.bundle.js"
            subprocess.run(["node","-e","require('esbuild').buildSync({entryPoints:[process.argv[1]],bundle:true,format:'iife',globalName:'RotaOrb',outfile:process.argv[2]})",str(folder/"native.mjs"),str(bundle)],cwd=ROOT,check=True)
            wrapper=folder/"rota-thinking-orbs.html"
            wrapper.write_text(f'<html><head>{HEADER}<script src="{relative(runtime/"gsap.min.js",folder)}"></script><script src="{bundle.name}"></script></head><body><div id="orb"><div data-orb-placement><canvas></canvas><div data-orb-label></div></div></div><script>const opts={{state:"searching",size:620,x:230,y:580,dark:true,label:"PROCESSANDO",color:"#c1121f",...window.ROTA_NATIVE_PARAMS}};const mounted=RotaOrb.mount(document.getElementById("orb"),{{duration:6}},opts,gsap);window.__timelines.orb=mounted.timeline;window.ROTA_NATIVE_DEFAULTS=opts;</script>{BRIDGE}</body></html>',encoding="utf-8")
            itemid="hm-native-thinking-orbs"
            files=[rel(f) for f in folder.rglob("*") if f.is_file()]
            candidates.append(dict(id=itemid,name="Esfera de processamento",category=rec["category"],kind="native",renderer="hyperframes",source=source("hyper-motion",rel(source_file).split("hyper-motion/",1)[1]),description=entry["description"],tags=entry["tags"],aspects=["9:16"],nativeAspect="9:16",nativeSize=[1080,1920],duration=6,previewFile=rel(wrapper),renderFile=rel(wrapper),dependencies=files+[rel(runtime/"gsap.min.js")],parameters={"duration":dict(type="number",label="Duração (s)",default=6,min=.5,max=60),"nativeConfig":dict(type="json",label="Estado, cor e dimensões (JSON)",default="{}",maxLength=40000)}))
            rec.update(status="candidate",id=itemid,reason="Aguardando teste de prévia")
        else:rec["reason"]="Fonte de componente ausente"
    elif entry["name"]=="kinetic-scenes":rec.update(status="duplicate",reason="Inventário de 125 cenas registrado individualmente")
    else:rec["reason"]="Exige montagem própria, módulos adicionais e teste de compatibilidade"
save(LIB/"import-candidates.json",candidates)
save(LIB/"import-inventory.json",records)
print("Candidatos:",len(candidates),"inventário:",len(records),collections.Counter(x["status"] for x in records),flush=True)
