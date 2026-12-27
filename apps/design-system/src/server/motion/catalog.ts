import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { MotionCatalog } from '@/features/motion-library/contract'
import { publicationAudit, publishedMotionIds } from './publication'

const root = join(process.cwd(), 'motion-release')
const current = JSON.parse(readFileSync(join(root, 'current.json'), 'utf8')) as { releaseId: string; catalogVersion: string }
if (!/^\d+\.\d+\.\d+-[a-f0-9]{16}$/.test(current.releaseId)) throw Error('Release Motion inválida.')
export const motionReleaseRoot = join(root, current.releaseId)
const catalog = JSON.parse(readFileSync(join(motionReleaseRoot, 'library/catalog.json'), 'utf8')) as Omit<MotionCatalog, 'releaseId'>
export const motionCatalog: MotionCatalog = { ...catalog, releaseId: current.releaseId,
  items: catalog.items.filter(item => publishedMotionIds.has(item.id)),
  presets: catalog.presets.filter(preset => preset.items.every(item => publishedMotionIds.has(item.id))),
}
export const motionById = new Map(motionCatalog.items.map(item => [item.id, item]))
export function motionIndex() {
  return {
    ...motionCatalog,
    catalogSha256: publicationAudit.catalogSha256,
    presets: motionCatalog.presets.map(preset => ({ ...preset, catalogVersion: motionCatalog.version })),
    items: motionCatalog.items.map(item => ({
      id: item.id, name: item.name, category: item.category, kind: item.kind, renderer: item.renderer,
      aspects: item.aspects, duration: item.duration, description: item.description, tags: item.tags,
      source: { label: item.source.label, license: item.source.license }, previewVerified: item.previewVerified,
      level: item.level, family: item.family, style: item.style,
      ...(item.renderer !== 'ffmpeg' ? { posterFile: item.posterFile ?? `generated/${item.id}.webp` } : {}),
    })),
  }
}
