import { chromium } from 'playwright'
import sharp from 'sharp'
import JSZip from 'jszip'
import { execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

// Renderiza a composição preparada por captura file://. Não inicia servidor ou worker.
const app = fileURLToPath(new URL('../', import.meta.url))
const base = join(app, 'motion-release')
const { releaseId } = JSON.parse(readFileSync(join(base, 'current.json'), 'utf8'))
const release = join(base, releaseId)
const catalog = JSON.parse(readFileSync(join(release, 'library/catalog.json'), 'utf8'))
const runtime = resolve(process.argv[2] ?? release)
const out = resolve(process.argv[3] ?? join(app, '../../artifacts/motion-validation/renders'))
mkdirSync(join(out, 'midia'), { recursive: true })
const temp = mkdtempSync(join(tmpdir(), 'rota-motion-render-'))
const ff = args => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { maxBuffer: 16 * 1024 * 1024 })
const probe = file => JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', file], { encoding: 'utf8' }))
const silence = seconds => Buffer.alloc(Math.round(seconds * 48000) * 2)
const trimSpeech = pcm => {
  const window = 480
  let first = -1, last = -1
  for (let sample = 0; sample + window <= pcm.length / 2; sample += window) {
    let energy = 0
    for (let i = 0; i < window; i++) energy += (pcm.readInt16LE((sample + i) * 2) / 32768) ** 2
    if (Math.sqrt(energy / window) > .008) { if (first < 0) first = sample; last = sample + window }
  }
  if (first < 0) throw Error('Fala sintetizada sem sinal.')
  return pcm.subarray(Math.max(0, first - 960) * 2, Math.min(pcm.length / 2, last + 960) * 2)
}
const wav = pcm => {
  const header = Buffer.alloc(44)
  header.write('RIFF'); header.writeUInt32LE(36 + pcm.length, 4); header.write('WAVEfmt ', 8)
  header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(1, 22)
  header.writeUInt32LE(48000, 24); header.writeUInt32LE(96000, 28); header.writeUInt16LE(2, 32)
  header.writeUInt16LE(16, 34); header.write('data', 36); header.writeUInt32LE(pcm.length, 40)
  return Buffer.concat([header, pcm])
}
const stamp = (seconds, sep) => {
  const ms = Math.round(seconds * 1000)
  return `${String(Math.floor(ms / 3600000)).padStart(2, '0')}:${String(Math.floor(ms / 60000) % 60).padStart(2, '0')}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}${sep}${String(ms % 1000).padStart(3, '0')}`
}
const browser = await chromium.launch({ headless: true, args: ['--allow-file-access-from-files'] })
try {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="#17263b"/><stop offset="1" stop-color="#a43832"/></linearGradient></defs><rect width="1080" height="1920" fill="url(#g)"/><circle cx="740" cy="630" r="280" fill="#e6b86b"/><path d="M0 1400L1080 950V1920H0Z" fill="#20384c"/><text x="80" y="1760" font-size="70" fill="white">MÍDIA DE TESTE</text></svg>`
  await sharp(Buffer.from(svg)).png().toFile(join(out, 'midia/demo.png'))
  const groups = [['First', 'scene', 'begins'], ['Second', 'detail', 'appears'], ['Final', 'scene', 'closes']]
  const chunks = [], rawChunks = [], words = [], rawWords = [], cuts = []
  let time = 0, rawTime = 0
  for (const [index, group] of groups.entries()) {
    const parts = []
    for (const word of group) {
      const pcm = ff(['-f', 'lavfi', '-i', `flite=text=${word}:voice=slt`, '-ar', '48000', '-ac', '1', '-f', 's16le', 'pipe:1'])
      parts.push(trimSpeech(pcm), silence(.08))
    }
    const raw = Buffer.concat(parts)
    const speed = index === 1 ? 1.25 : 1
    let edited = raw
    if (speed !== 1) {
      const path = join(temp, 'speed.wav')
      writeFileSync(path, wav(raw))
      edited = ff(['-i', path, '-af', `atempo=${speed}`, '-ar', '48000', '-ac', '1', '-f', 's16le', 'pipe:1'])
    }
    const ratio = edited.length / raw.length
    let offset = 0
    for (const [wordIndex, word] of group.entries()) {
      const length = parts[wordIndex * 2].length
      const start = time + offset / 96000 * ratio
      words.push({ start: +start.toFixed(3), end: +(start + length / 96000 * ratio).toFixed(3), text: word })
      rawWords.push({ start: +(rawTime + offset / 96000).toFixed(3), end: +(rawTime + (offset + length) / 96000).toFixed(3), text: word })
      offset += length + parts[wordIndex * 2 + 1].length
    }
    cuts.push({ rawStart: +rawTime.toFixed(3), rawEnd: +(rawTime + raw.length / 96000).toFixed(3), speed, finalStart: +time.toFixed(3), finalEnd: +(time + edited.length / 96000).toFixed(3) })
    chunks.push(edited); rawChunks.push(raw); time += edited.length / 96000; rawTime += raw.length / 96000
    if (index < 2) {
      const gap = index ? .9 : .7
      chunks.push(silence(.08)); rawChunks.push(silence(gap)); time += .08; rawTime += gap
    }
  }
  writeFileSync(join(out, 'voz-bruta.wav'), wav(Buffer.concat(rawChunks)))
  writeFileSync(join(out, 'midia/voz.wav'), wav(Buffer.concat(chunks)))
  writeFileSync(join(out, 'midia/palavras.json'), JSON.stringify(words, null, 2) + '\n')
  writeFileSync(join(out, 'mapa-de-cortes.json'), JSON.stringify(cuts, null, 2) + '\n')
  const srt = words.map((w, i) => `${i + 1}\n${stamp(w.start, ',')} --> ${stamp(w.end, ',')}\n${w.text}\n`).join('\n')
  const vtt = 'WEBVTT\n\n' + words.map(w => `${stamp(w.start, '.')} --> ${stamp(w.end, '.')}\n${w.text}\n`).join('\n')
  writeFileSync(join(out, 'legenda.srt'), srt); writeFileSync(join(out, 'legenda.vtt'), vtt)
  writeFileSync(join(out, 'conferencia-legendas.json'), JSON.stringify({
    method: 'Palavras sintetizadas isoladamente. Tempos calculados pelos tamanhos PCM e pela duração após atempo.',
    rawSilenceSeconds: [0.7, 0.9], remainingSilenceSeconds: [.08, .08], acceleratedSegment: { index: 1, speed: 1.25 }, rawWords,
    expectedAndObserved: words.map(w => ({ text: w.text, expected: [w.start, w.end], srt: [stamp(w.start, ','), stamp(w.end, ',')], vtt: [stamp(w.start, '.'), stamp(w.end, '.')] })),
  }, null, 2) + '\n')
  if (!process.env.MOTION_AUDIO_ONLY) {
  const sfx = catalog.items.find(i => i.renderer === 'ffmpeg')
  const report = []
  for (const id of ['rota-template-urgente-plantao', 'rota-template-edital-lupa', 'rota-template-plataforma-tour']) {
    const item = catalog.items.find(i => i.id === id)
    if (!item) throw Error(`Template ausente: ${id}`)
    const params = Object.fromEntries(Object.entries(item.parameters).map(([k, v]) => [k, v.default]))
    params.duration = Math.max(params.duration, Math.ceil(time + .5))
    params.media = 'midia/demo.png'; params.narration = 'midia/voz.wav'; params.wordsFile = 'midia/palavras.json'
    const selection = { catalogVersion: catalog.version, aspect: '9:16', renderer: 'hyperframes', items: [
      { id, order: 1, params }, { id: sfx.id, order: 2, params: Object.fromEntries(Object.entries(sfx.parameters).map(([k, v]) => [k, v.default])) },
    ] }
    const dir = join(temp, id), input = join(out, `${id}.json`)
    writeFileSync(input, JSON.stringify(selection, null, 2) + '\n')
    const env = { ...process.env, ROTA_MOTION_RUNTIME: runtime }
    const cli = join(release, 'scripts/library.mjs')
    execFileSync(process.execPath, [cli, 'validate', input, out], { env })
    execFileSync(process.execPath, [cli, 'prepare', input, dir, out], { env })
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 })
    await page.goto(pathToFileURL(join(dir, 'index.html')).href, { waitUntil: 'load' })
    await page.evaluate(() => document.fonts.ready)
    const output = join(out, `${id}.mp4`)
    const frames = join(temp, `${id}-frames`)
    mkdirSync(frames)
    for (let frame = 0; frame < Math.ceil(params.duration * 15); frame++) {
      await page.evaluate(t => { window.__timelines.main.seek(t, false); return true }, frame / 15)
      await page.screenshot({ type: 'jpeg', quality: 88, path: join(frames, `frame-${String(frame).padStart(4, '0')}.jpg`) })
    }
    await page.close()
    execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-framerate', '15', '-i', join(frames, 'frame-%04d.jpg'),
      '-i', join(out, 'midia/voz.wav'), '-i', join(release, sfx.renderFile), '-vf', 'fps=30',
      '-filter_complex', '[1:a]apad[voice];[2:a]volume=0.25,adelay=200:all=1[fx];[voice][fx]amix=inputs=2:normalize=0,alimiter=limit=0.95[a]',
      '-map', '0:v', '-map', '[a]', '-t', String(params.duration), '-c:v', 'libx264', '-threads', '2', '-preset', 'ultrafast', '-crf', '23', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart', output], { cwd: out, stdio: 'pipe', maxBuffer: 16 * 1024 * 1024 })
    const info = probe(output)
    report.push({ id, method: 'RotaTemplate preparado, Chromium file:// 15 fps, FFmpeg 30 fps', duration: info.format.duration,
      streams: info.streams.map(({ codec_type, codec_name, width, height, r_frame_rate }) => ({ codec_type, codec_name, width, height, r_frame_rate })) })
    console.log(output)
  }
  const zip = new JSZip()
  zip.file('proximo-video.json', readFileSync(join(out, 'rota-template-urgente-plantao.json')))
  for (const file of ['demo.png', 'voz.wav', 'palavras.json']) zip.file(`midia/${file}`, readFileSync(join(out, 'midia', file)))
  writeFileSync(join(out, 'proximo-video.zip'), await zip.generateAsync({ type: 'nodebuffer' }))
  writeFileSync(join(out, 'ffprobe.json'), JSON.stringify(report, null, 2) + '\n')
  }
} finally {
  await browser.close()
  rmSync(temp, { recursive: true, force: true })
}
