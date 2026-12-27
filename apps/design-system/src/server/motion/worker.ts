import { spawn, execFile } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { mkdtemp, mkdir, readFile, writeFile, rm, stat, statfs } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { Readable } from 'node:stream'
import { Pool } from 'pg'
import { privateMotionStorage } from './storage'
import { uploadMotionOutput } from './output'
import { gsapConfirmed, publishedIdsForRelease } from './publication'
import { motionDimensions, validateMotion, type MotionCatalog, type MotionSelection } from '../../features/motion-library/contract'

const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 3 })
const schema = process.env.DESIGN_SCHEMA === 'design' ? 'design' : 'public'
const table = (name: 'motion_jobs' | 'motion_assets' | 'motion_job_assets') => `"${schema}"."${name}"`
const hash = (data: Buffer) => createHash('sha256').update(data).digest('hex')
async function fileHash(path: string) {
  const digest = createHash('sha256')
  for await (const chunk of createReadStream(path)) digest.update(chunk)
  return digest.digest('hex')
}
const runFile = promisify(execFile)
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))
const root = join(process.cwd(), 'motion-release')
let stopping = false
process.on('SIGTERM', () => { stopping = true })
process.on('SIGINT', () => { stopping = true })

type Job = { id: string; owner_id: string; release_id: string; selection: MotionSelection; asset_map: Record<string, string>; lease_token: string }
async function claim(): Promise<Job | undefined> {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query('SELECT pg_advisory_xact_lock(741953211)')
    await client.query(`UPDATE ${table('motion_jobs')} SET
      status=CASE WHEN cancel_requested THEN 'canceled' WHEN attempts >= 2 THEN 'failed' ELSE 'queued' END,
      error=CASE WHEN attempts >= 2 AND NOT cancel_requested THEN 'Worker interrompido.' ELSE NULL END,
      lease_token=NULL, lease_until=NULL, updated_at=now()
      WHERE status IN ('preparing','rendering','validating') AND lease_until < now()`)
    const active = (await client.query(`SELECT 1 FROM ${table('motion_jobs')}
      WHERE status IN ('preparing','rendering','validating') LIMIT 1`)).rowCount
    let job: Job | undefined
    if (!active) {
      const token = randomUUID()
      job = (await client.query(`UPDATE ${table('motion_jobs')} SET status='preparing', attempts=attempts+1,
        lease_token=$1, lease_until=now()+interval '2 minutes', updated_at=now()
        WHERE id=(SELECT id FROM ${table('motion_jobs')} WHERE status='queued' AND NOT cancel_requested
          ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1) RETURNING *`, [token])).rows[0]
    }
    await client.query('COMMIT')
    return job
  } catch (error) { await client.query('ROLLBACK'); throw error }
  finally { client.release() }
}
function run(command: string, args: string[], cwd: string, signal: AbortSignal, env: NodeJS.ProcessEnv) {
  return new Promise<void>((resolve, reject) => {
    const child = spawn(command, args, { cwd, env, detached: true, stdio: 'ignore' })
    const terminate = () => {
      if (child.pid) { try { process.kill(-child.pid, 'SIGKILL') } catch { /* already exited */ } }
    }
    signal.addEventListener('abort', terminate, { once: true })
    if (signal.aborted) terminate()
    child.once('error', reject)
    child.once('exit', code => {
      signal.removeEventListener('abort', terminate)
      if (code === 0 && !signal.aborted) resolve()
      else reject(Error('Falha no processo de render.'))
    })
  })
}
async function update(job: Job, status: string, extra = '') {
  const result = await pool.query(`UPDATE ${table('motion_jobs')} SET status=$1, updated_at=now()
    WHERE id=$2 AND lease_token=$3 AND NOT cancel_requested${extra}`, [status, job.id, job.lease_token])
  if (!result.rowCount) throw Error('Job cancelado ou lease perdido.')
}
async function processJob(job: Job) {
  const controller = new AbortController()
  const configuredTimeout = Number(process.env.MOTION_RENDER_TIMEOUT_MS ?? 20 * 60_000)
  const timeout = setTimeout(() => controller.abort(), Math.min(120 * 60_000, Math.max(60_000, Number.isFinite(configuredTimeout) ? configuredTimeout : 20 * 60_000)))
  const heartbeat = setInterval(() => {
    void pool.query(`UPDATE ${table('motion_jobs')} SET lease_until=now()+interval '2 minutes'
      WHERE id=$1 AND lease_token=$2 AND NOT cancel_requested RETURNING id`, [job.id, job.lease_token])
      .then(r => { if (!r.rowCount) controller.abort() }).catch(() => controller.abort())
  }, 10_000)
  const dir = await mkdtemp(join(tmpdir(), 'motion-job-'))
  let stage = 'preparação'
  try {
    if (!/^\d+\.\d+\.\d+-[a-f0-9]{16}$/.test(job.release_id)) throw Error('Release inválida.')
    const release = join(root, job.release_id)
    const raw = JSON.parse(await readFile(join(release, 'library/catalog.json'), 'utf8')) as MotionCatalog
    const catalog = { ...raw, releaseId: job.release_id }
    const allowed = publishedIdsForRelease(job.release_id)
    if (!gsapConfirmed() || job.selection.items.some(item => !allowed.has(item.id))) throw Error('Publicação pendente.')
    if (validateMotion(job.selection, catalog).length) throw Error('Seleção inválida.')
    const seconds = job.selection.items.reduce((sum, entry) => sum + Number(entry.params.duration ?? 0), 0)
    const disk = await statfs(dir)
    const free = Number(disk.bavail) * Number(disk.bsize)
    // Reserva para vídeo intermediário, saída e arquivos temporários do navegador.
    const required = 1024 ** 3 + Math.max(1024 ** 3, seconds * 12 * 1024 ** 2)
    if (free < required) throw Error('Espaço temporário insuficiente.')
    if (job.selection.renderer === 'remotion' && process.env.MOTION_REMOTION_LICENSE_CONFIRMED !== 'true') throw Error('Licença Remotion pendente.')
    const { client, bucket } = await privateMotionStorage()
    for (const [path, id] of Object.entries(job.asset_map)) {
      if (!/^midia\/[a-zA-Z0-9_-]+\.[a-z0-9]+$/i.test(path)) throw Error('Caminho inválido.')
      const asset = (await pool.query(`SELECT object_key,sha256 FROM ${table('motion_assets')}
        WHERE id=$1 AND owner_id=$2`, [id, job.owner_id])).rows[0]
      if (!asset) throw Error('Mídia indisponível.')
      const stream = await client.getObject(bucket, asset.object_key)
      const chunks: Buffer[] = []
      for await (const chunk of stream as Readable) chunks.push(Buffer.from(chunk))
      const data = Buffer.concat(chunks)
      if (hash(data) !== asset.sha256) throw Error('Checksum inválido.')
      await mkdir(join(dir, 'midia'), { recursive: true })
      await writeFile(join(dir, path), data)
    }
    const selectionPath = join(dir, 'selection.json')
    const prepared = join(dir, 'prepared')
    await writeFile(selectionPath, JSON.stringify(job.selection))
    // O processo de render recebe somente configuração de execução, sem credenciais.
    const env: NodeJS.ProcessEnv = {
      PATH: process.env.PATH, HOME: dir, TMPDIR: dir, NODE_ENV: 'production', DO_NOT_TRACK: '1',
      PUPPETEER_EXECUTABLE_PATH: '/usr/local/bin/motion-chromium', HYPERFRAMES_BROWSER_PATH: '/usr/local/bin/motion-chromium',
      HYPERFRAMES_CHROME_SANDBOX: '0',
    }
    await run(process.execPath, [join(release, 'scripts/library.mjs'), 'prepare', selectionPath, prepared, dir],
      dir, controller.signal, { ...env, ROTA_MOTION_RUNTIME: release })
    stage = 'renderização'
    await update(job, 'rendering')
    const rawVideo = join(dir, 'render.mp4')
    if (job.selection.renderer === 'hyperframes') {
      await run(process.execPath, [join(release, 'scripts/engine.mjs'), 'hyperframes', prepared, rawVideo,
        '--workers', '1', '--no-browser-gpu'], dir, controller.signal, { ...env, ROTA_MOTION_RUNTIME: release })
    } else {
      await run(process.execPath, [join(release, 'scripts/engine.mjs'), 'remotion',
        join(release, 'engines/remotion/library.jsx'), 'BibliotecaRota', rawVideo,
        `--props=${join(prepared, 'props.json')}`, `--public-dir=${join(prepared, 'public')}`,
        '--browser-executable=/usr/local/bin/motion-chromium', '--concurrency=1'], dir, controller.signal, env)
    }
    stage = 'validação'
    await update(job, 'validating')
    const finalVideo = join(dir, 'final.mp4')
    // As faixas são montadas pela ordem canônica da seleção.
    const catalogById = new Map(catalog.items.map(item => [item.id, item]))
    const tracks: { path: string; start: number; duration: number; volume: number }[] = []
    const words: { start: number; end: number; text: string }[] = []
    let needsCaptionBurn = false
    let cursor = 0, previousStart = 0, previousDuration = 0
    for (const entry of job.selection.items) {
      const item = catalogById.get(entry.id)!
      if (item.renderer === 'ffmpeg') {
        tracks.push({ path: join(prepared, job.selection.renderer === 'remotion' ? 'public' : '', `sfx-${entry.order}.mp3`),
          start: previousStart, duration: Math.min(item.duration, previousDuration || item.duration), volume: Number(entry.params.volume ?? 1) })
      } else {
        const duration = Number(entry.params.duration)
        previousStart = cursor; previousDuration = duration
        for (const [field, rule] of Object.entries(item.parameters)) {
          if (!entry.params[field]) continue
          const ext = String(entry.params[field]).split('.').at(-1)
          const path = join(prepared, job.selection.renderer === 'remotion' ? 'public' : '', `${field}-${entry.order}.${ext}`)
          if (rule.type === 'audio' || (rule.type === 'media' && field === 'media' && item.kind === 'template' &&
              !entry.params.narration && /^(mp4|mov|webm)$/.test(ext ?? ''))) {
            // A mídia de vídeo pode não ter faixa de áudio. Confere antes de incluí-la.
            const probe = await runFile('ffprobe', ['-v', 'error', '-select_streams', 'a', '-show_entries', 'stream=index', '-of', 'csv=p=0', path], { timeout: 15000 })
            if (probe.stdout.trim()) tracks.push({ path, start: cursor, duration, volume: 1 })
          }
          if (rule.type === 'words') {
            const lines = JSON.parse(await readFile(path, 'utf8')) as typeof words
            if (lines.some(w => w.end > duration)) throw Error('Palavras fora da duração.')
            words.push(...lines.map(w => ({ start: cursor + w.start, end: cursor + w.end, text: w.text })))
            // O template HyperFrames já desenha as palavras na própria cena.
            if (item.kind !== 'template' || job.selection.renderer !== 'hyperframes') needsCaptionBurn = true
          }
        }
        cursor += duration
      }
    }
    const args = ['-v', 'error', '-y', '-i', rawVideo]
    for (const track of tracks) args.push('-i', track.path)
    if (tracks.length) {
      const filters = tracks.map((t, i) => `[${i + 1}:a]atrim=duration=${t.duration},volume=${t.volume},adelay=${Math.round(t.start * 1000)}:all=1[a${i}]`)
      filters.push(`${tracks.map((_, i) => `[a${i}]`).join('')}amix=inputs=${tracks.length}:normalize=0,alimiter=limit=0.95[aout]`)
      args.push('-filter_complex', filters.join(';'), '-map', '0:v:0', '-map', '[aout]', '-c:a', 'aac', '-b:a', '192k')
    } else args.push('-map', '0:v:0', '-an')
    const captionFiles: string[] = []
    if (words.length) {
      const stamp = (seconds: number, separator: string) => {
        const ms = Math.round(seconds * 1000)
        return `${String(Math.floor(ms / 3600000)).padStart(2, '0')}:${String(Math.floor(ms / 60000) % 60).padStart(2, '0')}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}${separator}${String(ms % 1000).padStart(3, '0')}`
      }
      const safeText = (text: string) => text.replace(/[<>\r\n]/g, ' ')
      const srt = words.map((w, i) => `${i + 1}\n${stamp(w.start, ',')} --> ${stamp(w.end, ',')}\n${safeText(w.text)}\n`).join('\n')
      const vtt = 'WEBVTT\n\n' + words.map(w => `${stamp(w.start, '.')} --> ${stamp(w.end, '.')}\n${safeText(w.text)}\n`).join('\n')
      await writeFile(join(dir, 'captions.srt'), srt)
      await writeFile(join(dir, 'captions.vtt'), vtt)
      if (needsCaptionBurn) args.push('-vf', `subtitles=${join(dir, 'captions.srt')}`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20')
      else args.push('-c:v', 'copy')
      captionFiles.push('srt', 'vtt')
    } else args.push('-c:v', 'copy')
    args.push('-movflags', '+faststart', '-t', String(cursor), finalVideo)
    await run('ffmpeg', args, dir, controller.signal, env)
    const { stdout } = await runFile('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', finalVideo],
      { timeout: 15000, env })
    const probe = JSON.parse(stdout) as { streams: { codec_type: string; width?: number; height?: number }[]; format: { duration: string } }
    const video = probe.streams.find(s => s.codec_type === 'video')
    const duration = Number(probe.format.duration)
    const [width, height] = motionDimensions(job.selection.aspect)
    if (!video || video.width !== width || video.height !== height || !Number.isFinite(duration) || Math.abs(duration - cursor) > 1 ||
        (tracks.length && !probe.streams.some(s => s.codec_type === 'audio'))) throw Error('MP4 inválido.')
    const size = (await stat(finalVideo)).size
    if (size > 2 * 1024 * 1024 * 1024) throw Error('MP4 acima do limite.')
    const checksum = await fileHash(finalVideo)
    const key = `motion/jobs/${job.id}/${job.lease_token}.mp4`
    const removeUploads = await uploadMotionOutput(client, bucket, key, finalVideo, dir, captionFiles)
    const saved = await pool.query(`UPDATE ${table('motion_jobs')} SET status='ready', output_key=$1,
      output_sha256=$2, result=$3, lease_token=NULL, lease_until=NULL, updated_at=now()
      WHERE id=$4 AND lease_token=$5 AND NOT cancel_requested`,
    [key, checksum, { duration, width, height, size, checksum, captions: Boolean(captionFiles.length) }, job.id, job.lease_token])
    if (!saved.rowCount) await removeUploads()
  } catch {
    await pool.query(`UPDATE ${table('motion_jobs')} SET status=CASE WHEN cancel_requested THEN 'canceled' ELSE 'failed' END,
      error=$1, lease_token=NULL, lease_until=NULL, updated_at=now() WHERE id=$2 AND lease_token=$3`,
    [`Falha na etapa de ${stage}.`, job.id, job.lease_token])
  } finally {
    clearTimeout(timeout); clearInterval(heartbeat)
    await rm(dir, { recursive: true, force: true })
  }
}

async function cleanup() {
  const { client: storage, bucket } = await privateMotionStorage()
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const jobs = (await client.query(`SELECT id,output_key,result FROM ${table('motion_jobs')}
      WHERE expires_at < now() AND status IN ('ready','failed','canceled')
      FOR UPDATE SKIP LOCKED LIMIT 20`)).rows
    for (const job of jobs) {
      if (job.output_key) {
        await storage.removeObject(bucket, job.output_key)
        if (job.result?.captions) {
          await storage.removeObject(bucket, job.output_key.replace(/\.mp4$/, '.srt'))
          await storage.removeObject(bucket, job.output_key.replace(/\.mp4$/, '.vtt'))
        }
      }
      await client.query(`DELETE FROM ${table('motion_job_assets')} WHERE job_id=$1`, [job.id])
      await client.query(`DELETE FROM ${table('motion_jobs')} WHERE id=$1`, [job.id])
    }
    const assets = (await client.query(`SELECT id,object_key FROM ${table('motion_assets')} a
      WHERE expires_at < now() AND NOT EXISTS
      (SELECT 1 FROM ${table('motion_job_assets')} j WHERE j.asset_id=a.id)
      FOR UPDATE SKIP LOCKED LIMIT 50`)).rows
    for (const asset of assets) {
      await storage.removeObject(bucket, asset.object_key)
      await client.query(`DELETE FROM ${table('motion_assets')} WHERE id=$1`, [asset.id])
    }
    await client.query('COMMIT')
  } catch (error) { await client.query('ROLLBACK'); throw error }
  finally { client.release() }
}

async function main() {
  let nextCleanup = 0
  while (!stopping) {
    try {
      const renderingEnabled = process.env.MOTION_RENDER_ENABLED === 'true'
      // A retenção continua após desligar novas submissões quando o bucket está configurado.
      if ((renderingEnabled || process.env.S3_BUCKET_MOTION?.trim()) && Date.now() >= nextCleanup) {
        await cleanup()
        nextCleanup = Date.now() + 3600_000
      }
      if (renderingEnabled) {
        const job = await claim()
        if (job) { await processJob(job); continue }
      }
    } catch { console.error('Motion worker indisponível; nova tentativa em 5 segundos.') }
    await sleep(5000)
  }
  await pool.end()
}
void main()
