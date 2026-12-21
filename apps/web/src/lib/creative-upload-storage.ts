import { createHash } from 'node:crypto'
import { Client } from 'minio'

const MAX_CREATIVE_BYTES = 20 * 1024 * 1024

export async function readVerifiedCreativeObject(key: string, checksum: string, size: number): Promise<Buffer> {
  const { S3_ENDPOINT, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, S3_BUCKET } = process.env
  if (!S3_ENDPOINT || !S3_ACCESS_KEY_ID || !S3_SECRET_ACCESS_KEY || !S3_BUCKET ||
      !Number.isSafeInteger(size) || size < 1 || size > MAX_CREATIVE_BYTES || !/^[a-f0-9]{64}$/i.test(checksum)) {
    throw new Error('Armazenamento ou recibo indisponível.')
  }
  const endpoint = new URL(S3_ENDPOINT.includes('://') ? S3_ENDPOINT : `https://${S3_ENDPOINT}`)
  const client = new Client({ endPoint: endpoint.hostname, port: Number(endpoint.port || (endpoint.protocol === 'https:' ? 443 : 80)),
    useSSL: endpoint.protocol === 'https:', accessKey: S3_ACCESS_KEY_ID, secretKey: S3_SECRET_ACCESS_KEY })
  const stat = await client.statObject(S3_BUCKET, key)
  if (stat.size !== size) throw new Error('Tamanho de mídia divergente.')
  const stream = await client.getObject(S3_BUCKET, key)
  const hash = createHash('sha256')
  const chunks: Buffer[] = []
  let bytes = 0
  for await (const chunk of stream) {
    const part = Buffer.from(chunk as Buffer)
    bytes += part.length
    if (bytes > size) { stream.destroy(); throw new Error('Mídia excede o tamanho registrado.') }
    hash.update(part)
    chunks.push(part)
  }
  if (bytes !== size || hash.digest('hex') !== checksum.toLowerCase()) throw new Error('Checksum de mídia divergente.')
  return Buffer.concat(chunks)
}

export async function verifyCreativeObject(key: string, checksum: string, size: number): Promise<boolean> {
  try { await readVerifiedCreativeObject(key, checksum, size); return true } catch { return false }
}
