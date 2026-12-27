import { Client } from 'minio'
import { ApiError } from '../api/routes/helpers'

let client: Client | undefined

export function isPrivateMotionPolicy(policy: string) {
  try {
    const parsed = JSON.parse(policy) as { Statement?: { Effect?: string; Principal?: unknown; NotPrincipal?: unknown }[] }
    return Array.isArray(parsed.Statement) && !parsed.Statement.some(statement => statement.Effect === 'Allow' &&
      (statement.NotPrincipal !== undefined || statement.Principal === undefined || JSON.stringify(statement.Principal).includes('*')))
  } catch { return false }
}

export function isR2Endpoint(endpoint: string) {
  try {
    const url = new URL(endpoint.includes('://') ? endpoint : `https://${endpoint}`)
    return url.protocol === 'https:' && (!url.port || url.port === '443') &&
      /^[a-f0-9]{32}(?:\.(?:eu|us|fedramp))?\.r2\.cloudflarestorage\.com$/i.test(url.hostname)
  } catch { return false }
}

export function motionStorage() {
  const endpoint = (process.env.S3_MOTION_ENDPOINT || process.env.S3_ENDPOINT)?.trim()
  const accessKey = process.env.S3_MOTION_ACCESS_KEY_ID?.trim()
  const secretKey = process.env.S3_MOTION_SECRET_ACCESS_KEY?.trim()
  const bucket = process.env.S3_BUCKET_MOTION?.trim()
  if (!endpoint || !accessKey || !secretKey || accessKey === process.env.S3_ACCESS_KEY_ID?.trim() ||
      accessKey === process.env.S3_SHARED_ACCESS_KEY_ID?.trim() || !bucket ||
      bucket === process.env.S3_PUBLIC_BUCKET || bucket === process.env.S3_BUCKET) {
    throw new ApiError(503, 'Configure um bucket privado exclusivo para Motion.')
  }
  if (!client) {
    const url = new URL(endpoint.includes('://') ? endpoint : `https://${endpoint}`)
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.pathname !== '/') {
      throw new ApiError(503, 'Endpoint de armazenamento Motion inválido.')
    }
    const useSSL = url.protocol === 'https:'
    client = new Client({ endPoint: url.hostname, port: Number(url.port || (useSSL ? 443 : 80)), useSSL,
      ...(isR2Endpoint(endpoint) ? { region: 'auto' } : {}), accessKey, secretKey })
  }
  // O bucket deve existir e ter política privada definida pelo operador.
  return { client, bucket, r2: isR2Endpoint(endpoint) }
}

export async function privateMotionStorage() {
  const storage = motionStorage()
  try {
    if (!await storage.client.bucketExists(storage.bucket)) throw Error()
    // R2 não implementa GetBucketPolicy. A privacidade é conferida no painel Cloudflare
    // e vinculada ao nome exato do bucket na configuração protegida.
    if (storage.r2) {
      if (process.env.MOTION_R2_PRIVATE_BUCKET !== storage.bucket) throw Error()
      return storage
    }
    let policy = ''
    try { policy = await storage.client.getBucketPolicy(storage.bucket) }
    catch (error) {
      if ((error as { code?: string }).code !== 'NoSuchBucketPolicy') throw error
    }
    if (policy && !isPrivateMotionPolicy(policy)) throw Error()
    return storage
  } catch { throw new ApiError(503, 'Não foi possível confirmar a política privada do bucket Motion.') }
}
