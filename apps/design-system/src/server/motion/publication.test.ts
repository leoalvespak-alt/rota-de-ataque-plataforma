import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { motionCatalog, motionIndex } from './catalog'
import { publicationAudit, publishedIdsForRelease, publishedMotionIds } from './publication'

describe('publicação Motion', () => {
  it('entrega somente IDs liberados na auditoria e preserva os quatro presets', () => {
    const index = motionIndex()
    expect(index.items.map(item => item.id).sort()).toEqual([...publishedMotionIds].sort())
    expect(index.items).toHaveLength(471)
    expect(index.presets).toHaveLength(4)
    expect(motionCatalog.items.filter(item => item.kind === 'template')).toHaveLength(12)
    expect(motionCatalog.items.filter(item => item.renderer === 'ffmpeg')).toHaveLength(40)
    for (const preset of index.presets) for (const entry of preset.items) expect(publishedMotionIds.has(entry.id)).toBe(true)
  })

  it('confere a revisão fixada e recusa caminhos de release inválidos', () => {
    const bytes = readFileSync(join(process.cwd(), 'motion-release', publicationAudit.releaseId, 'library/catalog.json'))
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(publicationAudit.catalogSha256)
    expect(publishedIdsForRelease(publicationAudit.releaseId)).toBe(publishedMotionIds)
    expect(() => publishedIdsForRelease('../outra-release')).toThrow()
  })
})
