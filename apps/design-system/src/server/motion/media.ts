import { execFile } from 'node:child_process'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { ApiError } from '../api/routes/helpers'

const run = promisify(execFile)
const extensions: Record<string, { mime: string; kind: 'media' | 'audio' | 'words' }> = {
  png: { mime: 'image/png', kind: 'media' }, jpg: { mime: 'image/jpeg', kind: 'media' },
  jpeg: { mime: 'image/jpeg', kind: 'media' }, webp: { mime: 'image/webp', kind: 'media' },
  mp4: { mime: 'video/mp4', kind: 'media' }, mov: { mime: 'video/quicktime', kind: 'media' },
  webm: { mime: 'video/webm', kind: 'media' }, wav: { mime: 'audio/wav', kind: 'audio' },
  mp3: { mime: 'audio/mpeg', kind: 'audio' }, m4a: { mime: 'audio/mp4', kind: 'audio' },
  aac: { mime: 'audio/aac', kind: 'audio' }, ogg: { mime: 'audio/ogg', kind: 'audio' },
  json: { mime: 'application/json', kind: 'words' },
}
export const MAX_MOTION_BYTES = 64 * 1024 * 1024
export async function inspectMotionMedia(data: Buffer, filename: string) {
  const extension = filename.split('.').at(-1)?.toLowerCase() ?? ''
  const rule = extensions[extension]
  if (!rule || !data.length || data.length > MAX_MOTION_BYTES) throw new ApiError(400, 'Formato ou tamanho de mídia inválido.')
  if (rule.kind === 'words') {
    try {
      const words = JSON.parse(data.toString('utf8')) as { start: number; end: number; text: string }[]
      if (!Array.isArray(words) || words.length > 20000 || words.some((w, i) =>
        !w || !Number.isFinite(w.start) || !Number.isFinite(w.end) || w.start < 0 || w.end <= w.start ||
        w.end > 600 || typeof w.text !== 'string' || w.text.length > 500 || (i > 0 && w.start < words[i - 1]!.end))) throw Error()
      return { extension, ...rule, metadata: { words: words.length } }
    } catch { throw new ApiError(400, 'Arquivo de palavras inválido.') }
  }
  const dir = await mkdtemp(join(tmpdir(), 'motion-probe-'))
  try {
    const path = join(dir, `input.${extension}`)
    await writeFile(path, data)
    const { stdout } = await run('ffprobe', ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', path], { timeout: 15000, maxBuffer: 1024 * 1024 })
    const probe = JSON.parse(stdout) as { format?: { format_name?: string; duration?: string }; streams?: { codec_type?: string; codec_name?: string; width?: number; height?: number }[] }
    const streams = probe.streams ?? []
    const video = streams.find(s => s.codec_type === 'video')
    const audio = streams.find(s => s.codec_type === 'audio')
    const formats: Record<string, string[]> = {
      png: ['png_pipe','png'], jpg: ['jpeg_pipe','mjpeg'], jpeg: ['jpeg_pipe','mjpeg'], webp: ['webp_pipe','webp'],
      mp4: ['mov','mp4'], mov: ['mov','mp4'], webm: ['matroska','webm'], wav: ['wav'], mp3: ['mp3'],
      m4a: ['mov','mp4'], aac: ['aac'], ogg: ['ogg'],
    }
    const format = probe.format?.format_name?.split(',') ?? []
    const duration = Number(probe.format?.duration ?? 0)
    if (!formats[extension]?.some(f => format.includes(f)) ||
      (rule.kind === 'media' && !video) || (rule.kind === 'audio' && !audio) ||
      (video && (!video.width || !video.height || video.width > 4096 || video.height > 4096)) ||
      !Number.isFinite(duration) || duration > 120) throw Error()
    return { extension, ...rule, metadata: { duration, width: video?.width, height: video?.height, codec: video?.codec_name ?? audio?.codec_name } }
  } catch { throw new ApiError(400, 'Tipo, duração ou dimensões da mídia inválidos.') }
  finally { await rm(dir, { recursive: true, force: true }) }
}
