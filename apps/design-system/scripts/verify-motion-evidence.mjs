import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const app = fileURLToPath(new URL('../', import.meta.url))
const dir = resolve(process.argv[2])
const current = JSON.parse(readFileSync(join(app, 'motion-release/current.json'), 'utf8'))
const release = join(app, 'motion-release', current.releaseId)
const catalog = JSON.parse(readFileSync(join(release, 'library/catalog.json'), 'utf8'))
const sfx = catalog.items.find(i => i.renderer === 'ffmpeg')
const ff = args => execFileSync('ffmpeg', ['-v', 'error', ...args], { maxBuffer: 32 * 1024 * 1024 })
const pcm = path => {
  const b = ff(['-i', path, '-f', 'f32le', '-ar', '8000', '-ac', '1', 'pipe:1'])
  return Array.from({ length: b.length / 4 }, (_, i) => b.readFloatLE(i * 4))
}
const data = JSON.parse(readFileSync(join(dir, 'conferencia-legendas.json'), 'utf8'))
const words = JSON.parse(readFileSync(join(dir, 'midia/palavras.json'), 'utf8'))
const cuts = JSON.parse(readFileSync(join(dir, 'mapa-de-cortes.json'), 'utf8'))
const srt = readFileSync(join(dir, 'legenda.srt'), 'utf8')
const vtt = readFileSync(join(dir, 'legenda.vtt'), 'utf8')
const observed = (samples, word) => {
  const start = Math.max(0, Math.floor((word.start - .12) * 8000))
  const end = Math.min(samples.length, Math.ceil((word.end + .12) * 8000))
  const active = []
  for (let pos = start; pos + 160 <= end; pos += 160) {
    const rms = Math.sqrt(samples.slice(pos, pos + 160).reduce((n, x) => n + x * x, 0) / 160)
    if (rms > .008) active.push(pos / 8000)
  }
  assert.ok(active.length, `Fala ausente: ${word.text}`)
  return [+(active[0]).toFixed(3), +(active.at(-1) + .02).toFixed(3)]
}
const edited = pcm(join(dir, 'midia/voz.wav')), raw = pcm(join(dir, 'voz-bruta.wav'))
const timing = words.map((word, i) => {
  const expected = [word.start, word.end], measured = observed(edited, word)
  const rawWord = data.rawWords[i], rawMeasured = observed(raw, rawWord)
  assert.equal(word.text, rawWord.text)
  assert.ok(Math.abs(measured[0] - word.start) <= .2 && Math.abs(measured[1] - word.end) <= .2, `Tempo editado: ${word.text}`)
  assert.ok(Math.abs(rawMeasured[0] - rawWord.start) <= .2 && Math.abs(rawMeasured[1] - rawWord.end) <= .2, `Tempo bruto: ${word.text}`)
  const entry = data.expectedAndObserved[i]
  assert.ok(srt.includes(`${entry.srt[0]} --> ${entry.srt[1]}\n${word.text}`))
  assert.ok(vtt.includes(`${entry.vtt[0]} --> ${entry.vtt[1]}\n${word.text}`))
  return { text: word.text, rawExpected: [rawWord.start, rawWord.end], rawMeasured, expected, measured }
})
assert.equal(cuts.length, 3); assert.equal(cuts[1].speed, 1.25)
for (let i = 0; i < 2; i++) {
  assert.ok(cuts[i + 1].rawStart - cuts[i].rawEnd > .6)
  assert.ok(Math.abs(cuts[i + 1].finalStart - cuts[i].finalEnd - .08) < .003)
}
const tiles = [], videos = [], probes = []
for (const id of ['rota-template-urgente-plantao', 'rota-template-edital-lupa', 'rota-template-plataforma-tour']) {
  const path = join(dir, `${id}.mp4`)
  const info = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', path], { encoding: 'utf8' }))
  probes.push({ id, ...info })
  const video = info.streams.find(s => s.codec_type === 'video'), audio = info.streams.find(s => s.codec_type === 'audio')
  assert.equal(video.width, 1080); assert.equal(video.height, 1920); assert.ok(audio)
  const mixed = pcm(path)
  assert.ok(mixed.some(v => Math.abs(v) > .05), 'Áudio vazio.')
  const reference = pcm(join(release, sfx.renderFile))
  let correlation = 0
  for (let shift = 1520; shift <= 1680; shift += 2) {
    let xy = 0, xx = 0, yy = 0
    for (let k = 0; k < Math.min(2400, reference.length); k += 4) {
      const x = reference[k], y = mixed[shift + k] ?? 0
      xy += x * y; xx += x * x; yy += y * y
    }
    if (xx && yy) correlation = Math.max(correlation, xy / Math.sqrt(xx * yy))
  }
  assert.ok(correlation > .1, 'SFX não identificado na mistura.')
  for (const time of [.8, 3.5, 6.5, 9.2]) {
    const frame = ff(['-ss', String(time), '-i', path, '-frames:v', '1', '-vf', 'scale=180:320', '-f', 'image2pipe', '-vcodec', 'png', 'pipe:1'])
    tiles.push(frame)
  }
  videos.push({ id, duration: Number(info.format.duration), video: video.codec_name, audio: audio.codec_name,
    width: video.width, height: video.height, fps: video.r_frame_rate, sfxCorrelation: +correlation.toFixed(3) })
}
await sharp({ create: { width: 720, height: 960, channels: 3, background: '#111111' } })
  .composite(tiles.map((input, i) => ({ input, left: (i % 4) * 180, top: Math.floor(i / 4) * 320 })))
  .png().toFile(join(dir, 'inspecao-mp4.png'))
writeFileSync(join(dir, 'verificacao-visual-audio.json'), JSON.stringify({ videos, timing, cuts,
  method: 'Energia PCM medida em janelas de 20 ms. SFX comparado por correlação ao áudio decodificado do MP4.' }, null, 2) + '\n')
writeFileSync(join(dir, 'ffprobe-completo.json'), JSON.stringify(probes, null, 2) + '\n')
console.log('Três MP4s, áudio, SFX e tempos de legenda conferidos.')
