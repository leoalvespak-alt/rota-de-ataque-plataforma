import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const [manifest, destination] = process.argv.slice(2);
if (!manifest || !destination) throw new Error('Uso: node scripts/new-project.mjs MANIFESTO PASTA-NOVA');
const source = await readFile(manifest, 'utf8');
const plan = JSON.parse(source.replace(/^\uFEFF/, ''));
const keys = ['width', 'height', 'duration', 'fps'];
for (const key of keys) {
  if (!Number.isFinite(plan[key]) || plan[key] <= 0) throw new Error('Valor inválido: ' + key);
}
if ([plan.width, plan.height].some(value => !Number.isInteger(value) || value % 2)) {
  throw new Error('Dimensões precisam ser inteiros pares.');
}
const gsap = resolve(process.env.ROTA_MOTION_RUNTIME || root, 'node_modules/gsap/dist/gsap.min.js');
const files = ['components/motion.js', 'components/graphics.js', 'templates/hyperframes/composition.js'];
const folder = resolve(destination);
const template = await readFile(resolve(root, 'templates/hyperframes/index.html'), 'utf8');
await readFile(gsap);
await mkdir(folder);
await Promise.all([
  ...files.map(file => copyFile(resolve(root, file), resolve(folder, file.split('/').at(-1)))),
  copyFile(gsap, resolve(folder, 'gsap.min.js')),
  writeFile(resolve(folder, 'index.html'), template.replace(/__([A-Z]+)__/g,
    (_, key) => String(plan[key.toLowerCase()]))),
  writeFile(resolve(folder, 'project.json'), JSON.stringify(plan, null, 2) + '\n'),
]);
console.log(folder);
