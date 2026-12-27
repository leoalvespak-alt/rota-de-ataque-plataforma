import { execFileSync, spawnSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import sharp from 'sharp'

if (!process.argv[2]) throw Error('Informe a pasta dos vídeos demonstrativos.')
const dir = resolve(process.argv[2])
const demos = JSON.parse(readFileSync(join(dir, 'relatorio.json'), 'utf8'))
if (demos.length !== 15) throw Error('São necessários 15 vídeos concluídos.')
const tiles = [], results = []
for (const [index, demo] of demos.entries()) {
  const video = join(dir, demo.file)
  const probe = JSON.parse(execFileSync('ffprobe', ['-v','error','-show_streams','-show_format','-of','json',video], { encoding:'utf8' }))
  const stream = probe.streams.find(s => s.codec_type === 'video')
  const audio = probe.streams.find(s => s.codec_type === 'audio')
  const duration = Number(probe.format.duration)
  if (!stream || !audio || Math.abs(duration - demo.duration) > 0.5) throw Error('Streams ou duração inválidos: ' + demo.file)
  const frames = []
  for (const fraction of [0.1, 0.45, 0.8]) {
    const image = execFileSync('ffmpeg', ['-v','error','-ss',String(duration*fraction),'-i',video,
      '-frames:v','1','-vf','scale=240:-2','-f','image2pipe','-vcodec','png','pipe:1'], { maxBuffer:8*1024*1024 })
    const stats = await sharp(image).stats()
    if (stats.channels.slice(0,3).every(c => c.mean < 5 && c.stdev < 3)) throw Error('Quadro vazio: ' + demo.file)
    frames.push({ fraction, entropy:stats.entropy })
    const tile = await sharp(image).resize(150,135,{fit:'contain',background:'#171717'}).png().toBuffer()
    tiles.push({ input:tile, left:(index%3)*450 + (frames.length-1)*150, top:Math.floor(index/3)*135 })
  }
  const volume = spawnSync('ffmpeg', ['-hide_banner','-t','5','-i',video,'-vn','-af','volumedetect','-f','null','-'], { encoding:'utf8' })
  const meanVolume = /mean_volume:\s*([-\d.]+) dB/.exec(volume.stderr ?? '')?.[1]
  if (!meanVolume || Number(meanVolume) < -70) throw Error('Áudio ausente ou silencioso: ' + demo.file)
  results.push({ file:demo.file, width:stream.width, height:stream.height, video:stream.codec_name,
    audio:audio.codec_name, duration, meanVolumeDb:Number(meanVolume), frames })
}
await sharp({create:{width:1350,height:675,channels:3,background:'#171717'}}).composite(tiles).png().toFile(join(dir,'contato-videos.png'))
writeFileSync(join(dir,'auditoria-videos.json'),JSON.stringify(results,null,2)+'\n')
console.log('15 MP4s conferidos por streams, duração, áudio e quadros amostrados.')
