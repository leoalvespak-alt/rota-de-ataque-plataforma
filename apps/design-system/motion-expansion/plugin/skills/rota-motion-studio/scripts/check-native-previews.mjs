import puppeteer from "puppeteer-core";
import {readFileSync,writeFileSync,mkdirSync,existsSync} from "node:fs";
import {join} from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";
import {createHash} from "node:crypto";
const root=fileURLToPath(new URL("../",import.meta.url)),lib=join(root,"library");
const read=n=>JSON.parse(readFileSync(join(lib,n),"utf8"));
const only=process.argv[2];
const previous=only&&existsSync(join(lib,"import-preview-results.json"))?read("import-preview-results.json"):{};
const items=read("import-candidates.json").filter(x=>!only||(only==="--retry"?!previous[x.id]?.ok:x.id.startsWith(only)));
const output=join(lib,"posters");mkdirSync(output,{recursive:true});
const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH||"C:/Program Files/Google/Chrome/Application/chrome.exe",headless:true,protocolTimeout:45000,args:["--disable-gpu","--disable-gpu-compositing","--allow-file-access-from-files","--disable-background-networking","--disable-extensions","--no-first-run"]});
const results={...previous};
const hash=b=>createHash("sha256").update(b).digest("hex");
let index=0,done=0;
async function worker(){
 const page=await browser.newPage();let errors=[],failedImages=[];
 await page.setRequestInterception(true);
 page.on("request",r=>{if(/^https?:/i.test(r.url()))r.abort();else r.continue();});
 page.on("pageerror",e=>errors.push(e.message));
 page.on("requestfailed",r=>{if(r.resourceType()==="image"&&r.url().startsWith("file:"))failedImages.push(r.url().split("/").at(-1));});
 while(index<items.length){
  const item=items[index++];
  if(item.kind!=="native")continue;
  errors=[];failedImages=[];
  try{
   const [w,h]=item.nativeSize;
   await page.setViewport({width:w,height:h,deviceScaleFactor:Math.max(.1,Math.min(1,320/w,400/h))});
   const url=pathToFileURL(join(root,item.previewFile));url.searchParams.set("config",item.parameters.nativeConfig.default);
   await page.goto(url.href,{waitUntil:"load",timeout:12000});
   await page.waitForFunction(()=>typeof window.ROTA_NATIVE_SEEK==="function",{timeout:4000});
   await page.evaluate(()=>Promise.race([document.fonts.ready,new Promise(r=>setTimeout(r,1500))]));
   const state=await page.evaluate(()=>{
     const timeline=Object.values(window.__timelines||{}).find(t=>typeof t.duration==="function");
     return {timing:timeline?.duration()||0,animated:document.getAnimations().length,config:window.ROTA_NATIVE_DEFAULTS||null,body:document.body.innerText.slice(0,300),images:[...document.images].filter(i=>i.src&&!i.complete||i.src&&i.naturalWidth===0).length};
   });
   if(errors.length)throw Error(errors.slice(0,2).join(" | "));
   const staticAllowed=item.source.repository==="Aaryan6/ai-video-library" && (item.source.upstreamPath.startsWith("assets/")||item.source.upstreamPath.startsWith("backgrounds/"));
   if(!state.timing&&!state.animated&&!staticAllowed)throw Error("Sem timeline ativa");
   if(state.images||failedImages.length)throw Error("Imagem local ausente: "+failedImages.slice(0,3).join(", "));
   // Compare two actual browser frames; save the second as the lazily loaded card poster.
   await page.evaluate(t=>window.ROTA_NATIVE_SEEK(t),Math.min(item.duration*.08,.24));
   const before=await page.screenshot({type:"webp",quality:72,captureBeyondViewport:false});
   await page.evaluate(t=>window.ROTA_NATIVE_SEEK(t),item.duration*.67);
   const after=await page.screenshot({type:"webp",quality:76,captureBeyondViewport:false});
   const moving=hash(before)!==hash(after);
   if(!moving&&!staticAllowed)throw Error("Quadros idênticos nos dois tempos");
   if(errors.length)throw Error(errors.slice(0,2).join(" | "));
   writeFileSync(join(output,item.id+".webp"),after);
   results[item.id]={ok:true,moving,config:state.config,timing:state.timing,posterFile:"library/posters/"+item.id+".webp"};
  }catch(e){results[item.id]={ok:false,reason:String(e.message||e).slice(0,330)};}
  if(++done%5===0){console.log(done,"tested",Object.values(results).filter(r=>r.ok).length,"OK");writeFileSync(join(lib,"import-preview-results.json"),JSON.stringify(results,null,2));}
 }
 await page.close();
}
try{await Promise.all(Array.from({length:3},()=>worker()));}
finally{await browser.close();writeFileSync(join(lib,"import-preview-results.json"),JSON.stringify(results,null,2));}
console.log("QA",Object.keys(results).length,Object.values(results).filter(r=>r.ok).length);
