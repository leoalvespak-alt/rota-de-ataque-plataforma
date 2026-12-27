import type { Client } from 'minio'
import { describe, expect, it, vi } from 'vitest'
import { uploadMotionOutput } from './output'

describe('arquivos de saída Motion', () => {
  it('remove vídeo e legendas quando a gravação do job é cancelada', async () => {
    const client = { fPutObject: vi.fn().mockResolvedValue(undefined), removeObject: vi.fn().mockResolvedValue(undefined) }
    const remove = await uploadMotionOutput(client as unknown as Client, 'motion', 'jobs/a.mp4', 'video.mp4', 'tmp', ['srt', 'vtt'])
    expect(client.fPutObject).toHaveBeenCalledTimes(3)
    await remove()
    expect(client.removeObject.mock.calls).toEqual([['motion', 'jobs/a.mp4'], ['motion', 'jobs/a.srt'], ['motion', 'jobs/a.vtt']])
  })

  it('tenta limpar os arquivos enviados se uma legenda falhar', async () => {
    const client = { fPutObject: vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(Error('falha')),
      removeObject: vi.fn().mockResolvedValue(undefined) }
    await expect(uploadMotionOutput(client as unknown as Client, 'motion', 'jobs/a.mp4', 'video.mp4', 'tmp', ['srt', 'vtt'])).rejects.toThrow('falha')
    expect(client.removeObject.mock.calls).toEqual([['motion', 'jobs/a.mp4'], ['motion', 'jobs/a.srt']])
  })
})
