import { createHash } from 'node:crypto'
import { Hono } from 'hono'
import { z } from 'zod'
import { ApiError } from './helpers'
import { MinioStorageAdapter, type StorageAdapter } from '@/server/storage/StorageAdapter'
import sharp, { type Metadata } from 'sharp'
import { pool } from '../db'
import { getAuthenticatedUserId } from '../auth'

const MAX_FILES = 10
const MAX_FILE_BYTES = 12 * 1024 * 1024

const UploadSchema = z.object({
  deliveryId: z.string().uuid(),
  projectId: z.string().uuid(),
  revision: z.number().int().positive(),
  files: z.array(z.object({
    filename: z.string().trim().min(1).max(255),
    mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp']),
    dataBase64: z.string().min(16),
    order: z.number().int().min(1).max(20),
    altText: z.string().trim().max(1000).optional(),
  })).min(1).max(MAX_FILES),
}).strict()

function resolveStorage(): { adapter: StorageAdapter; publicBaseUrl: string | null } | null {
  const endpoint = process.env.S3_ENDPOINT?.trim()
  const accessKey = process.env.S3_ACCESS_KEY_ID?.trim()
  const secretKey = process.env.S3_SECRET_ACCESS_KEY?.trim()
  const bucket = process.env.S3_BUCKET?.trim()
  if (!endpoint || !accessKey || !secretKey || !bucket) return null
  let endPoint = endpoint
  let useSSL = true
  let port = 443
  if (endpoint.includes('://')) {
    const url = new URL(endpoint)
    endPoint = url.hostname
    useSSL = url.protocol === 'https:'
    port = url.port ? Number(url.port) : (useSSL ? 443 : 80)
  }
  const adapter = new MinioStorageAdapter({ endPoint, port, accessKey, secretKey, bucket, useSSL })
  const publicBase = process.env.S3_PUBLIC_BASE_URL?.trim() || null
  return { adapter, publicBaseUrl: publicBase ? publicBase.replace(/\/$/u, '') : null }
}

function extensionFor(mimeType: string): string {
  if (mimeType === 'image/jpeg') return 'jpg'
  if (mimeType === 'image/webp') return 'webp'
  return 'png'
}

/**
 * Upload verificado de arte do editor para o storage de objetos.
 * O checksum e o tamanho são calculados no servidor e o objeto é relido depois
 * do envio: o retorno da Ponte só aceita manifesto emitido aqui.
 */
export const creativeUploadRoutes = new Hono()
  .post('/', async (c) => {
    const storage = resolveStorage()
    if (!storage) {
      throw new ApiError(503, 'Storage de objetos não configurado para upload de arte.')
    }
    let raw: unknown
    try {
      raw = await c.req.json()
    } catch {
      throw new ApiError(400, 'JSON inválido.')
    }
    const parsed = UploadSchema.safeParse(raw)
    if (!parsed.success) throw new ApiError(400, parsed.error.issues[0]?.message ?? 'Manifesto de upload inválido.')

    const actor = getAuthenticatedUserId(c)
    const delivery = (await pool.query<{ payload: { revision?: number; design_project_id?: string | null; correlation_id: string }; variant_revision: number }>(
      `SELECT d.payload, COALESCE(v.revision, 1) AS variant_revision
       FROM creative_bridge_deliveries d JOIN editorial.unified_creatives v ON v.id = d.variant_id
       JOIN design.editorial_projects p ON p.delivery_id=d.id AND p.id=$2::uuid AND p.editorial_revision=$3 AND p.owner_id=$4
       WHERE d.id = $1 AND d.status IN ('created', 'accepted')`, [parsed.data.deliveryId, parsed.data.projectId, parsed.data.revision, actor],
    )).rows[0]
    if (!delivery || Number(delivery.variant_revision) !== parsed.data.revision ||
        (delivery.payload.design_project_id ?? delivery.payload.correlation_id) !== parsed.data.projectId) {
      throw new ApiError(409, 'Entrega, projeto ou revisão divergente.')
    }
    const assets: Array<Record<string, unknown>> = []
    for (const file of parsed.data.files) {
      const base64 = file.dataBase64.includes(',') ? file.dataBase64.split(',').pop() ?? '' : file.dataBase64
      const buffer = Buffer.from(base64, 'base64')
      if (buffer.byteLength === 0) throw new ApiError(400, `Arquivo vazio: ${file.filename}.`)
      if (buffer.byteLength > MAX_FILE_BYTES) throw new ApiError(413, `Arquivo acima do limite: ${file.filename}.`)

      let image: Metadata
      try { image = await sharp(buffer, { limitInputPixels: 40_000_000 }).metadata() }
      catch { throw new ApiError(400, `Imagem inválida: ${file.filename}.`) }
      const formats: Record<string, string> = { png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp' }
      if (!image.width || !image.height || !image.format || formats[image.format] !== file.mimeType) {
        throw new ApiError(400, `Tipo ou dimensões inválidos: ${file.filename}.`)
      }

      const checksum = createHash('sha256').update(buffer).digest('hex')
      const key = `creative-bridge/${checksum.slice(0, 2)}/${checksum}.${extensionFor(file.mimeType)}`
      await storage.adapter.upload(key, buffer, file.mimeType)
      const persisted = await storage.adapter.exists(key)
      if (!persisted) throw new ApiError(502, `Falha ao confirmar o objeto enviado: ${file.filename}.`)

      const storageRef = storage.publicBaseUrl
        ? `${storage.publicBaseUrl}/${key}`
        : storage.adapter.getUrl(key)

      const receipt = (await pool.query<{ id: string }>(
        `INSERT INTO design.creative_upload_receipts
         (delivery_id, project_id, revision, actor_id, object_key, storage_ref, filename, media_order, mime_type, width, height, checksum, size_bytes, alt_text)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id`,
        [parsed.data.deliveryId, parsed.data.projectId, parsed.data.revision, actor, key, storageRef, file.filename,
          file.order, file.mimeType, image.width, image.height, checksum, buffer.byteLength, file.altText ?? null],
      )).rows[0]!

      assets.push({
        receiptId: receipt.id,
        width: image.width,
        height: image.height,
        objectId: key,
        storageRef,
        filename: file.filename,
        order: file.order,
        mimeType: file.mimeType,
        checksum,
        sizeBytes: buffer.byteLength,
        ...(file.altText ? { altText: file.altText } : {}),
      })
    }

    return c.json({
      assets: assets.sort((left, right) => Number(left.order) - Number(right.order)),
      verifiedAt: new Date().toISOString(),
      checksumAlgorithm: 'sha256',
    }, 201)
  })
