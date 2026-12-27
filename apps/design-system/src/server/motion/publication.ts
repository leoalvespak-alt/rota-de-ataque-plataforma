import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

export const publicationAudit = JSON.parse(readFileSync(join(process.cwd(), 'motion-publication-audit.json'), 'utf8')) as {
  releaseId: string; catalogSha256: string; items: { id: string; source: string; category: string; reason: string; decision: 'allow' | 'pending' }[]
}
const current = JSON.parse(readFileSync(join(process.cwd(), 'motion-release/current.json'), 'utf8')) as { releaseId: string }
const catalog = readFileSync(join(process.cwd(), 'motion-release', current.releaseId, 'library/catalog.json'))
if (publicationAudit.releaseId !== current.releaseId || createHash('sha256').update(catalog).digest('hex') !== publicationAudit.catalogSha256) {
  throw Error('Auditoria Motion incompatível com a release.')
}
export const publishedMotionIds = new Set(publicationAudit.items.filter(item => item.decision === 'allow').map(item => item.id))
export const gsapConfirmed = () => process.env.MOTION_GSAP_CONFIRMED === 'true'

// Jobs já aceitos conservam a auditoria da release com que foram criados.
export function publishedIdsForRelease(releaseId: string): Set<string> {
  if (!/^\d+\.\d+\.\d+-[a-f0-9]{16}$/.test(releaseId)) throw Error('Release inválida.')
  if (releaseId === publicationAudit.releaseId) return publishedMotionIds
  const audit = JSON.parse(readFileSync(join(process.cwd(), 'motion-publication-audits', `${releaseId}.json`), 'utf8')) as typeof publicationAudit
  const catalog = readFileSync(join(process.cwd(), 'motion-release', releaseId, 'library/catalog.json'))
  if (audit.releaseId !== releaseId || createHash('sha256').update(catalog).digest('hex') !== audit.catalogSha256) {
    throw Error('Auditoria histórica incompatível com a release.')
  }
  return new Set(audit.items.filter(item => item.decision === 'allow').map(item => item.id))
}
