import type { Client } from 'minio'
import { join } from 'node:path'

// Registra a chave antes do envio para cobrir falhas de resposta do armazenamento.
export async function uploadMotionOutput(client: Client, bucket: string, key: string, video: string, dir: string, captions: string[]) {
  const uploadedKeys: string[] = []
  const removeUploads = async () => {
    const results = await Promise.allSettled(uploadedKeys.map(objectKey => client.removeObject(bucket, objectKey)))
    if (results.some(result => result.status === 'rejected')) console.error('Limpeza de arquivos temporários Motion pendente.')
  }
  try {
    uploadedKeys.push(key)
    await client.fPutObject(bucket, key, video, { 'Content-Type': 'video/mp4' })
    for (const extension of captions) {
      if (extension !== 'srt' && extension !== 'vtt') throw Error('Legenda inválida.')
      const captionKey = key.replace(/\.mp4$/, `.${extension}`)
      uploadedKeys.push(captionKey)
      await client.fPutObject(bucket, captionKey, join(dir, `captions.${extension}`),
        { 'Content-Type': extension === 'srt' ? 'application/x-subrip' : 'text/vtt' })
    }
  } catch (error) {
    await removeUploads()
    throw error
  }
  return removeUploads
}
