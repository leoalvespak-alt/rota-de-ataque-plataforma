import {
  readFileSync,
  writeFileSync,
  existsSync,
  mkdirSync,
  copyFileSync,
  statSync,
} from "node:fs";
import { resolve, relative, dirname, join, isAbsolute } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

const root = fileURLToPath(new URL("../", import.meta.url));
const library = join(root, "library");
const catalog = JSON.parse(readFileSync(join(library, "catalog.json"), "utf8"));
const byId = new Map(catalog.items.map((item) => [item.id, item]));
const read = (path) =>
  JSON.parse(readFileSync(path, "utf8").replace(/^\uFEFF/, ""));
const write = (path, value) =>
  writeFileSync(path, JSON.stringify(value, null, 2) + "\n");
const inside = (base, path) =>
  typeof path === "string" &&
  !isAbsolute(path) &&
  !relative(base, resolve(base, path)).startsWith("..");
const file = (base, path) =>
  inside(base, path) &&
  existsSync(resolve(base, path)) &&
  statSync(resolve(base, path)).isFile();

const inspectedPaths = new Map();
function inspectItem(item) {
  const paths = [
    item.renderFile,
    item.source.file,
    item.previewFile,
    ...(item.posterFile ? [item.posterFile] : []),
    ...(item.dependencies || []),
  ];
  return paths
    .filter((path) => { if (!inspectedPaths.has(path)) inspectedPaths.set(path,file(root,path)); return !inspectedPaths.get(path); })
    .map((path) => `Arquivo ausente: ${path}`);
}

function validate(selection, mediaRoot) {
  const errors = [];
  if (![catalog.version, "1.0.0"].includes(selection.catalogVersion))
    errors.push(`Versão esperada: ${catalog.version}`);
  if (selection.aspect !== "9:16") errors.push("Seleção requer 9:16.");
  if (!["hyperframes", "remotion"].includes(selection.renderer))
    errors.push("Renderizador inválido.");
  if (!Array.isArray(selection.items) || !selection.items.length)
    return [...errors, "Seleção vazia."];
  let visual = 0;
  for (const [index, entry] of selection.items.entries()) {
    const item = byId.get(entry.id);
    if (!item) {
      errors.push(`ID desconhecido: ${entry.id}`);
      continue;
    }
    if (entry.order !== index + 1) errors.push(`Ordem inválida: ${entry.id}`);
    if (!item.aspects.includes(selection.aspect))
      errors.push(`Proporção incompatível: ${entry.id}`);
    if (item.renderer !== "ffmpeg" && item.renderer !== selection.renderer)
      errors.push(`Motor incompatível: ${entry.id}`);
    if (item.renderer !== "ffmpeg") visual++;
    errors.push(...inspectItem(item));
    const params = entry.params;
    if (!params || typeof params !== "object" || Array.isArray(params)) {
      errors.push(`Parâmetros inválidos: ${entry.id}`);
      continue;
    }
    for (const name of Object.keys(params))
      if (!item.parameters[name])
        errors.push(`Parâmetro desconhecido: ${entry.id}.${name}`);
    for (const [name, rule] of Object.entries(item.parameters)) {
      const value = params[name];
      if (
        rule.type === "number" &&
        (typeof value !== "number" ||
          !Number.isFinite(value) ||
          value < rule.min ||
          value > rule.max)
      )
        errors.push(`${entry.id}.${name}: use ${rule.min} a ${rule.max}`);
      if (
        rule.type === "string" &&
        (typeof value !== "string" || value.length > rule.maxLength)
      )
        errors.push(`${entry.id}.${name}: texto inválido`);
      if (rule.type === "color" && !/^#[0-9a-f]{6}$/i.test(value))
        errors.push(`${entry.id}.${name}: cor hexadecimal inválida`);
      if (rule.type === "json") {
        try { const obj = JSON.parse(value); if (!obj || Array.isArray(obj) || typeof obj !== "object") throw Error(); }
        catch { errors.push(`${entry.id}.${name}: JSON inválido`); }
      }
      if (rule.type === "enum" && !rule.options.includes(value))
        errors.push(`${entry.id}.${name}: opção inválida`);
      if (
        ["media","audio","words"].includes(rule.type) &&
        (typeof value !== "string" ||
          (value &&
            (!file(mediaRoot, value) ||
              !(rule.type === "words" ? /\.json$/i : rule.type === "audio" ? /\.(wav|mp3|m4a|aac|ogg)$/i : (rule.accept === "image" ? /\.(png|jpe?g|webp)$/i : /\.(png|jpe?g|webp|mp4|mov|webm)$/i)).test(value))))
      )
        errors.push(
          `${entry.id}.${name}: mídia ausente, formato ou caminho inválido`,
        );
    }
  }
  for (const entry of selection.items) {
    if (!entry.params?.wordsFile || !file(mediaRoot, entry.params.wordsFile)) continue;
    try {
      const words = read(resolve(mediaRoot, entry.params.wordsFile));
      if (!Array.isArray(words) || words.some((w,i) => !Number.isFinite(w.start) || !Number.isFinite(w.end) || w.start < 0 || w.end <= w.start || w.end > entry.params.duration || typeof w.text !== "string" || (i && w.start < words[i-1].end))) throw Error();
    } catch { errors.push(`${entry.id}: palavras finais inválidas ou fora da duração`); }
  }
  if (!visual) errors.push("Inclua ao menos um recurso visual.");
  return errors;
}

function buildInterface() {
  const nativeRuntime = join(library,"native-runtime");
  mkdirSync(nativeRuntime,{recursive:true});
  const runtimeRoot = join(process.env.ROTA_MOTION_RUNTIME || root,"node_modules","gsap","dist");
  const runtimeFiles = new Set(catalog.items.flatMap(item=>(item.dependencies||[]).filter(path=>path.startsWith("library/native-runtime/"))));
  for (const path of runtimeFiles) {
    const name=path.split("/").at(-1);
    const original=join(runtimeRoot,name);
    if (existsSync(original)) copyFileSync(original,join(nativeRuntime,name));
  }

  const timing = readFileSync(
    join(
      library,
      "sources/hyper-motion/kit/source/lib/components/typewriter-timing.mjs",
    ),
    "utf8",
  );
  writeFileSync(
    join(library, "typewriter.js"),
    timing.replace(
      "export {typewriterTiming};",
      "window.typewriterTiming = typewriterTiming;",
    ),
  );
  const status = Object.fromEntries(
    catalog.items.map((item) => [item.id, inspectItem(item)]),
  );
  const report = existsSync(join(library,"import-report.json")) ? read(join(library,"import-report.json")) : {};
  const uiReport = {bySource:report.bySource||{},byCategory:report.byCategory||{},totalCatalog:report.totalCatalog||catalog.items.length};
  const code = `window.ROTA_CATALOG = ${JSON.stringify(catalog)};\nwindow.ROTA_FILES = ${JSON.stringify(status)};\nwindow.ROTA_IMPORT_REPORT = ${JSON.stringify(uiReport)};\n`;
  writeFileSync(join(library, "catalog-data.js"), code);
  if (Object.values(status).some((errors) => errors.length))
    throw Error("Arquivos faltando no catálogo.");
  console.log(
    `${catalog.items.length} recursos. Catálogo estático atualizado.`,
  );
}

function prepare(selection, output, mediaRoot) {
  const errors = validate(selection, mediaRoot);
  if (errors.length) throw Error(errors.join("\n"));
  if (existsSync(output)) throw Error("A pasta de saída precisa ser nova.");
  const gsap = join(
    process.env.ROTA_MOTION_RUNTIME || root,
    "node_modules/gsap/dist/gsap.min.js",
  );
  if (selection.renderer === "hyperframes" && !existsSync(gsap))
    throw Error("Instale as dependências com npm ci --ignore-scripts.");
  mkdirSync(output, { recursive: true });
  const assetsDir =
    selection.renderer === "remotion" ? join(output, "public") : output;
  if (selection.renderer === "remotion") mkdirSync(assetsDir);
  else {
    for (const name of ["scene.js", "scene.css", "typewriter.js", "template-scene.js", "template-scene.css", "native-scene.js"])
      copyFileSync(join(library, name), join(output, name));
    copyFileSync(gsap, join(output, "gsap.min.js"));
  }
  mkdirSync(join(assetsDir, "brand"));
  for (const name of [
    "Rajdhani-Bold.ttf",
    "IBMPlexSans.ttf",
    "rajdhani-OFL.txt",
    "ibmplexsans-OFL.txt",
  ])
    copyFileSync(join(library, "brand", name), join(assetsDir, "brand", name));
  const fonts = join(library, 'sources/ai-video-library/assets/fonts');
  const fontOut = join(output, 'library/sources/ai-video-library/assets/fonts');
  mkdirSync(fontOut, { recursive: true });
  for (const font of JSON.parse(readFileSync(join(library, 'third-party/ai-fonts/manifest.json'), 'utf8'))) copyFileSync(join(fonts, font.file), join(fontOut, font.file));
  const visuals = [],
    sounds = [],
    assets = [],
    scenes = [];
  let cursor = 0;
  for (const entry of selection.items) {
    const item = byId.get(entry.id);
    const params = { ...entry.params };
    if (item.renderer === "ffmpeg") {
      const name = `sfx-${entry.order}.mp3`;
      copyFileSync(join(root, item.renderFile), join(assetsDir, name));
      sounds.push({
        name,
        start: visuals.at(-1)?.start || 0,
        duration: Math.min(
          item.duration,
          visuals.at(-1)?.params.duration || item.duration,
        ),
        volume: params.volume,
      });
      assets.push({
        path: name,
        rights: item.source.license,
        source: item.source.repository,
      });
      continue;
    }
    for (const [field,rule] of Object.entries(item.parameters)) {
      if (!["media","audio","words"].includes(rule.type) || !params[field]) continue;
      const value = params[field];
      if (rule.type === "words") params.words = read(resolve(mediaRoot,value));
      const name = `${field}-${entry.order}${value.slice(value.lastIndexOf("."))}`;
      copyFileSync(resolve(mediaRoot,value),join(assetsDir,name));
      params[field] = name;
      assets.push({path:name,rights:"Mídia fornecida pelo operador; confirmar autorização",source:"local"});
    }
    if (item.kind === "native") {
      for (const path of [item.previewFile,item.source.file,...(item.dependencies || [])]) {
        const dest = join(output,path);
        mkdirSync(dirname(dest),{recursive:true});
        copyFileSync(join(root,path),dest);
      }
      const vendor = join(output,"library","native-runtime");
      mkdirSync(vendor,{recursive:true});
      copyFileSync(gsap,join(vendor,"gsap.min.js"));
    }
    const duration = Math.round(params.duration * 30) / 30;
    params.duration = duration;
    visuals.push({ item, params, start: cursor, order: entry.order });
    const end = Math.round((cursor + duration) * 30) / 30;
    if (item.kind === "template") {
      let sceneStart = cursor;
      for (const [i,scene] of item.scenes.entries()) {
        const sceneEnd = i === item.scenes.length-1 ? end : Math.round((sceneStart + duration*scene.duration/item.duration)*30)/30;
        scenes.push({id:`${entry.order}-${scene.id}`,start:sceneStart,end:sceneEnd,intent:scene.label,layout:scene.layout,transition:scene.transition,text:params[scene.title],caption:params[scene.caption]});
        sceneStart = sceneEnd;
      }
    } else scenes.push({id:`${item.id}-${entry.order}`,start:cursor,end,intent:item.name});
    cursor = end;
  }
  for (const sound of sounds)
    sound.duration = Math.min(sound.duration, cursor - sound.start);
  write(join(output, "selection.json"), selection);
  write(join(output, "project.json"), {
    title: "Seleção Rota Motion Studio",
    flow: "autonomo",
    mode: "editorial",
    width: 1080,
    height: 1920,
    fps: 30,
    duration: cursor,
    brief: {
      objective: "Prévia de recursos selecionados",
      audience: "Candidatos a concursos",
      platform: "Reels",
      message: "Demonstração editorial",
      nextAction: "",
    },
    references: visuals.map((v) => ({
      source: v.item.source.repository,
      revision: v.item.source.revision,
    })),
    safeInsets: [86, 192, 194, 442],
    assets,
    scenes,
  });
  if (selection.renderer === "remotion") {
    write(join(output, "props.json"), { visuals, sounds, duration: cursor });
    console.log(`Composição Remotion preparada em ${output} (${cursor}s).`);
    return;
  }
  const safeJson = JSON.stringify(visuals).replace(/</g, "\\u003c");
  const visualMarkup = visuals
    .map(({ item, params, start, order }) => {
      let media = "";
      if (params.media) {
        if (/\.(mp4|mov|webm)$/i.test(params.media))
          media = `<video id="media-${order}" class="footage" src="${params.media}" ${item.kind === "template" && !params.narration ? 'data-has-audio="true"' : "muted"} data-start="${start}" data-duration="${params.duration}" data-track-index="${1000 + order}"></video>`;
        else media = `<img class="footage" src="${params.media}" alt="">`;
      }
      if (item.kind === "template" && params.screenMedia && /\.(mp4|mov|webm)$/i.test(params.screenMedia)) {
        const sceneIndex = item.scenes.findIndex(s => s.layout.startsWith("screen"));
        if (sceneIndex >= 0) {
          const offset = item.scenes.slice(0,sceneIndex).reduce((a,s)=>a+s.duration,0)*params.duration/item.duration;
          const length = item.scenes[sceneIndex].duration*params.duration/item.duration;
          media += `<video id="screen-${order}" class="template-screen-video" src="${params.screenMedia}" muted data-start="${start+offset}" data-duration="${length}" data-track-index="${2000+order}"></video>`;
        }
      }
      if (params.narration) media += `<audio id="narration-${order}" src="${params.narration}" data-start="${start}" data-duration="${params.duration}" data-track-index="${3000+order}" data-volume="1"></audio>`;
      return `<section class="motion-scene" id="scene-${order}">${media}</section>`;
    })
    .join("\n");
  const soundMarkup = sounds
    .map(
      (s, i) =>
        `<audio id="sound-${i}" src="${s.name}" data-start="${s.start}" data-duration="${s.duration}" data-track-index="${i + 10}" data-volume="${s.volume}"></audio>`,
    )
    .join("\n");
  writeFileSync(
    join(output, "index.html"),
    `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><link rel="stylesheet" href="scene.css"><link rel="stylesheet" href="template-scene.css">
<style>body{margin:0}#main{position:relative;width:1080px;height:1920px;overflow:hidden}</style></head>
<body><main id="main" data-composition-id="main" data-start="0" data-duration="${cursor}" data-width="1080" data-height="1920" data-fps="30">
${visualMarkup}
${soundMarkup}
</main><script src="gsap.min.js"></script><script src="typewriter.js"></script><script src="template-scene.js"></script><script src="native-scene.js"></script><script src="scene.js"></script>
<script>
window.ROTA_RENDER_PROJECT = true;
const master = gsap.timeline({paused:true});
for (const {item,params,start,order} of ${safeJson}) {
  const host = document.getElementById('scene-'+order);
  const child = RotaScene.create(host,item,params);
  child.paused(false);
  master.set(host,{visibility:'visible'},start);
  master.add(child,start);
  master.set(host,{visibility:'hidden'},start+params.duration);
}
window.__timelines={main:master};
</script></body></html>`,
  );
  console.log(`Composição preparada em ${output} (${cursor}s).`);
}

const [command, input, output, mediaArg] = process.argv.slice(2);
try {
  if (command === "build") buildInterface();
  else if (command === "list") {
    console.log(
      JSON.stringify(
        catalog.items.filter(
          (item) =>
            !input ||
            JSON.stringify(item).toLowerCase().includes(input.toLowerCase()),
        ),
        null,
        2,
      ),
    );
  } else if (command === "check-catalog") {
    const errors = catalog.items.flatMap(inspectItem);
    if (
      new Set(catalog.items.map((item) => item.id)).size !==
      catalog.items.length
    )
      errors.push("IDs duplicados");
    const checksums=new Map();
    for(const item of catalog.items){
      const path=item.source.file;
      if(!item.source.sha256||!file(root,path))continue;
      if(!checksums.has(path))checksums.set(path,createHash("sha256").update(readFileSync(join(root,path))).digest("hex"));
      if(checksums.get(path)!==item.source.sha256)errors.push(`Fonte alterada desde a importação: ${item.id}`);
    }
    if (errors.length) throw Error(errors.join("\n"));
    console.log(`${catalog.items.length} recursos válidos.`);
  } else if (["validate", "prepare"].includes(command) && input) {
    const selection = read(resolve(input));
    const mediaRoot = resolve(
      (command === "validate" ? output : mediaArg) || dirname(resolve(input)),
    );
    const errors = validate(selection, mediaRoot);
    if (errors.length) throw Error(errors.join("\n"));
    if (command === "prepare" && output)
      prepare(selection, resolve(output), mediaRoot);
    else if (command === "validate") {
      for (const entry of selection.items)
        console.log(
          `${entry.order} ${entry.id} -> ${resolve(root, byId.get(entry.id).renderFile)}`,
        );
      console.log("Seleção válida.");
    } else throw Error("Informe a pasta de saída.");
  } else
    throw Error(
      "Uso: library.mjs build | list [busca] | check-catalog | validate JSON [PASTA-MÍDIA] | prepare JSON PASTA [PASTA-MÍDIA]",
    );
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
