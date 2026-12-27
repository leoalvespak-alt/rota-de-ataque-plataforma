import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const config = {
  tide: {title: 'A linha da maré', duration: 7, mode: 'editorial',
    scenes: [['mare', 0, 4, 'Mostrar o avanço na régua'], ['consequencia', 4, 7, 'Nomear a consequência']]},
  dial: {title: 'Lastro', duration: 7, mode: 'publicidade',
    scenes: [['material', 0, 4, 'Mostrar o ajuste e seu peso'], ['marca', 4, 7, 'Revelar o objeto e o nome']]},
  wave: {title: 'Como viaja um pulso', duration: 9, mode: 'educacao',
    scenes: [['impulso', 0, 2.75, 'Iniciar o pulso'], ['propagacao', 2.75, 130 / 24, 'Acompanhar a transmissão'],
      ['oscilacao', 130 / 24, 9, 'Distinguir posição horizontal e oscilação']]},
  audit: {title: 'Volte ao que errou', duration: 7.5, mode: 'auditoria',
    scenes: [['antes', 0, 3.5, 'Exibir o clichê para comparação'],
      ['depois', 3.5, 7.5, 'Trocar categorias vazias por uma ação']]},
};
const [key, folder] = process.argv.slice(2);
const lesson = config[key];
if (!lesson || !folder) throw new Error('Uso: scaffold.mjs tide|dial|wave|audit PASTA-NOVA');

const width = key === 'tide' ? 720 : 1280;
const height = key === 'tide' ? 1280 : 720;
const {duration, title, mode} = lesson;
const fps = 24;
const out = resolve(folder);
const cues = key === 'wave'
  ? JSON.parse(await readFile(resolve(root, 'examples/cues-wave.json'), 'utf8'))
  : [];
await mkdir(out);
const modules = resolve(process.env.ROTA_MOTION_RUNTIME || root, 'node_modules');
await Promise.all([
  copyFile(resolve(root, 'components/motion.js'), resolve(out, 'motion.js')),
  copyFile(resolve(root, 'examples/scenes.js'), resolve(out, 'scenes.js')),
  copyFile(resolve(modules, 'gsap/dist/gsap.min.js'), resolve(out, 'gsap.min.js')),
  writeFile(resolve(out, 'cues.js'), 'window.RotaCues = ' + JSON.stringify(cues) + ';\n'),
  writeFile(resolve(out, 'project.json'), JSON.stringify({
    title, mode, duration, fps, width, height, flow: 'autonomo', assets: [], audioRequired: true,
    scenes: lesson.scenes.map(([id, start, end, intent]) => ({id, start, end, intent})),
  }, null, 2) + '\n'),
]);

await writeFile(resolve(out, 'index.html'), [
  '<!doctype html><html lang="pt-BR"><meta charset="utf-8">',
  '<title>' + title + '</title>',
  '<style>html,body{margin:0;overflow:hidden;background:#111}canvas{display:block}</style>',
  '<body><main data-composition-id="main" data-start="0" data-duration="' + duration +
    '" data-width="' + width + '" data-height="' + height + '">',
  '<canvas id="picture" width="' + width + '" height="' + height + '"></canvas></main>',
  '<script src="gsap.min.js"></script><script src="motion.js"></script><script src="cues.js"></script><script src="scenes.js"></script>',
  '<script>',
  'const ctx = document.querySelector("canvas").getContext("2d", {alpha:false});',
  'const draw = (t) => RotaScenes.' + key + '(ctx,t);',
  'const position = {t:0};',
  'const tl = gsap.timeline({paused:true});',
  'tl.to(position,{t:' + duration + ',duration:' + duration + ',ease:"none",onUpdate:()=>draw(position.t)});',
  'window.__timelines = {main:tl};',
  'window.rotaDraw = draw; draw(0);',
  '</script></body></html>',
].join('\n'));
