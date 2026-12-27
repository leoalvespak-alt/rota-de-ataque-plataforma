// Preview the bundled Canvas timeline without starting the full capture pipeline.
import {spawn} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {once} from 'node:events';

const [project, output, chrome, startArg = '0', countArg] = process.argv.slice(2);
if (!project || !output || !chrome) {
  throw new Error('Uso: canvas-preview.mjs PASTA MP4 CAMINHO_CHROMIUM [FRAME_INICIAL] [QUANTIDADE]');
}
if (existsSync(output)) throw new Error('A saída já existe.');
const runtime = process.env.ROTA_MOTION_RUNTIME;
const require = createRequire(runtime ? resolve(runtime, 'package.json') : import.meta.url);
const puppeteer = require('puppeteer-core').default;
const plan = JSON.parse((await readFile(resolve(project, 'project.json'), 'utf8')).replace(/^\uFEFF/, ''));
const {fps, duration, width, height} = plan;
const frames = Math.round(fps * duration);
const start = Number(startArg);
const count = countArg === undefined ? frames - start : Number(countArg);
if (![start, count, width, height].every(Number.isInteger) ||
    start < 0 || count < 1 || !Number.isFinite(frames) || start + count > frames || fps <= 0) {
  throw new Error('Quadros ou manifesto inválidos.');
}
const browser = await puppeteer.launch({
  executablePath: chrome, headless: 'shell', pipe: true,
  args: ['--disable-gpu', '--allow-file-access-from-files'],
});
let encoder;
try {
  const page = await browser.newPage();
  await page.setViewport({width, height});
  await page.goto(pathToFileURL(resolve(project, 'index.html')).href);
  const adapter = await page.evaluate(() => Boolean(window.rotaDraw && window.__timelines?.main &&
    document.querySelectorAll('canvas').length === 1 && !document.querySelector('video, audio')));
  if (!adapter) throw new Error('O capturador exige uma única tela Canvas das demonstrações, sem mídia HTML.');
  encoder = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-nostdin', '-n',
    '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', 'pipe:0',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17', '-pix_fmt', 'yuv420p',
    '-threads', '3', '-movflags', '+faststart', resolve(output)],
  {windowsHide: true, stdio: ['pipe', 'inherit', 'inherit']});
  let intakeError;
  encoder.stdin.on('error', (error) => { intakeError = error; });
  const exit = once(encoder, 'close');
  exit.catch(() => {}); // spawn errors are propagated below, including a missing FFmpeg.
  for (let frame = start; frame < start + count; frame += 1) {
    if (intakeError) throw intakeError;
    const jpeg = await page.evaluate((time) => {
      window.__timelines.main.totalTime(time, false);
      // totalTime(0) on a fresh paused timeline can skip the update.
      if (time === 0) window.rotaDraw(0);
      return document.querySelector('canvas').toDataURL('image/jpeg', 0.94).split(',')[1];
    }, frame / fps);
    if (!encoder.stdin.write(Buffer.from(jpeg, 'base64'))) {
      await Promise.race([once(encoder.stdin, 'drain'), exit.then(() => {
        throw new Error('FFmpeg encerrou antes de receber todos os frames.');
      })]);
    }
  }
  encoder.stdin.end();
  const [status] = await exit;
  if (status) throw new Error('FFmpeg encerrou com código ' + status);
  console.log(count + ' frames Canvas codificados em ' + output);
} finally {
  if (encoder?.exitCode === null) encoder.kill();
  await browser.close();
}
