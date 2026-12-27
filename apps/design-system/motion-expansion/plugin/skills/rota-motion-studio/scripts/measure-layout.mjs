// Measure explicitly marked DOM elements on a trusted local composition.
import {createRequire} from 'node:module';
import {readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const [directory, output, executablePath, rawTimes] = process.argv.slice(2);
if (!directory || !output || !executablePath || !rawTimes) {
  throw new Error('Uso: measure-layout.mjs PROJETO MANIFESTO-NOVO CHROMIUM 0,1.5,3');
}
const runtime = process.env.ROTA_MOTION_RUNTIME;
const require = createRequire(runtime ? resolve(runtime, 'package.json') : import.meta.url);
const puppeteer = require('puppeteer-core').default;
const plan = JSON.parse((await readFile(resolve(directory, 'project.json'), 'utf8')).replace(/^\uFEFF/, ''));
const times = rawTimes.split(',').map(value => value.trim() === '' ? NaN : Number(value));
if (!times.every(time => Number.isFinite(time) && time >= 0 && time < plan.duration)) {
  throw new Error('Informe apenas tempos dentro da composição.');
}
const browser = await puppeteer.launch({
  executablePath, headless: 'shell', pipe: true,
  args: ['--disable-gpu', '--allow-file-access-from-files'],
});
try {
  const page = await browser.newPage();
  await page.setRequestInterception(true);
  page.on('request', request => {
    if (/^(file:|data:|blob:)/.test(request.url())) void request.continue();
    else void request.abort();
  });
  await page.setViewport({width: plan.width, height: plan.height});
  await page.goto(pathToFileURL(resolve(directory, 'index.html')).href, {waitUntil: 'load'});
  await page.evaluate(() => document.fonts.ready.then(() => true));
  const samples = [];
  for (const time of times) {
    const boxes = await page.evaluate(time => {
      const root = document.querySelector('[data-composition-id]');
      const timeline = window.__timelines?.[root?.dataset.compositionId];
      if (!timeline || !root) throw new Error('Composição ou timeline principal ausente.');
      const marked = [...root.querySelectorAll('[data-audit-id]')];
      if (!marked.length) throw new Error('Marque elementos com data-audit-id.');
      timeline.totalTime(time, false);
      const origin = root.getBoundingClientRect();
      return marked.flatMap(element => {
        const checks = [element, ...parents(element, root)];
        if (!element.checkVisibility({checkOpacity: true, checkVisibilityCSS: true}) ||
            checks.some(node => {
              const start = Number(node.dataset.start);
              const duration = Number(node.dataset.duration);
              return Number.isFinite(start) && Number.isFinite(duration) &&
                (time < start || time >= start + duration);
            })) return [];
        const box = element.getBoundingClientRect();
        if (!box.width || !box.height) return [];
        const computed = getComputedStyle(element);
        const signals = [];
        if (computed.backdropFilter !== 'none') signals.push('filtro de fundo');
        if (computed.backgroundImage.includes('gradient(')) signals.push('gradiente');
        if (computed.boxShadow !== 'none') signals.push('sombra de caixa');
        if (computed.textShadow !== 'none') signals.push('sombra no texto');
        if (computed.borderTopLeftRadius !== '0px' && computed.backgroundColor !== 'rgba(0, 0, 0, 0)') {
          signals.push('contêiner arredondado preenchido');
        }
        return [{
          id: element.dataset.auditId,
          rect: [box.x - origin.x, box.y - origin.y, box.width, box.height],
          safe: element.dataset.auditSafe !== 'false',
          collisionGroup: element.dataset.auditGroup,
          signals,
        }];
      });

      function parents(node, top) {
        const chain = [];
        for (let p = node.parentElement; p && p !== top; p = p.parentElement) chain.push(p);
        return chain;
      }
    }, time);
    samples.push({time, boxes});
  }
  if (!samples.some(sample => sample.boxes.length)) throw new Error('Nenhum elemento visível nos tempos pedidos.');
  plan.framingChecks = samples;
  await writeFile(resolve(output), JSON.stringify(plan, null, 2) + '\n', {flag: 'wx'});
} finally {
  await browser.close();
}
