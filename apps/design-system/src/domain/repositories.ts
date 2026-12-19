import { del, get, keys, set } from 'idb-keyval'
import { z } from 'zod'
import { migrateProject } from './migrations'
import { type ProjectDocument, projectDocumentSchema } from './documents'

const PREFIX = 'rda-project:'
const BACKUP_PREFIX = 'rda-project-backup:'
export const PROJECT_BACKUP_FORMAT = 'rda-local-projects-v1' as const

export const projectBackupBundleSchema = z.object({
  format: z.literal(PROJECT_BACKUP_FORMAT),
  exportedAt: z.string(),
  projects: z.array(projectDocumentSchema),
})

export type ProjectBackupBundle = z.infer<typeof projectBackupBundleSchema>

export interface ProjectBackupImportResult {
  imported: string[]
  skippedConflicts: Array<{ id: string; name: string; existingUpdatedAt: number; incomingUpdatedAt: number }>
  overwritten: string[]
}

export class ProjectRepository {
  async save(project: ProjectDocument, preserveUpdatedAt = false): Promise<void> {
    await set(`${PREFIX}${project.id}`, preserveUpdatedAt ? project : { ...project, updatedAt: Date.now() })
  }

  async load(id: string): Promise<ProjectDocument | undefined> {
    const raw = await get<unknown>(`${PREFIX}${id}`)
    if (!raw) return undefined
    const result = migrateProject(raw)
    if (result.migrated) {
      await set(`${BACKUP_PREFIX}${id}:${Date.now()}`, result.backup)
      await this.save(result.project)
    }
    return result.project
  }

  async list(): Promise<ProjectDocument[]> {
    const allKeys = await keys()
    const projectKeys = allKeys.filter((key): key is string => typeof key === 'string' && key.startsWith(PREFIX))
    return (await Promise.all(projectKeys.map((key) => this.load(key.slice(PREFIX.length))))).filter((item): item is ProjectDocument => Boolean(item))
  }

  async remove(id: string): Promise<void> { await del(`${PREFIX}${id}`) }

  async exportBundle(): Promise<ProjectBackupBundle> {
    const projects = (await this.list()).sort((left, right) => right.updatedAt - left.updatedAt)
    return {
      format: PROJECT_BACKUP_FORMAT,
      exportedAt: new Date().toISOString(),
      projects,
    }
  }

  async importBundle(raw: unknown, options: { overwriteIds?: string[] } = {}): Promise<ProjectBackupImportResult> {
    const candidate = raw as { format?: unknown; projects?: unknown[] }
    if (!candidate || candidate.format !== PROJECT_BACKUP_FORMAT || !Array.isArray(candidate.projects)) {
      throw new Error('Arquivo de backup inválido: formato esperado não encontrado.')
    }
    const overwriteSet = new Set(options.overwriteIds ?? [])
    const existingList = await this.list()
    const existingById = new Map(existingList.map((item) => [item.id, item]))
    const result: ProjectBackupImportResult = { imported: [], skippedConflicts: [], overwritten: [] }

    for (const item of candidate.projects) {
      const migrated = migrateProject(item).project
      const existing = existingById.get(migrated.id)
      if (existing && !overwriteSet.has(migrated.id)) {
        result.skippedConflicts.push({
          id: migrated.id,
          name: migrated.name,
          existingUpdatedAt: existing.updatedAt,
          incomingUpdatedAt: migrated.updatedAt,
        })
        continue
      }
      if (existing) {
        await set(`${BACKUP_PREFIX}${existing.id}:${Date.now()}`, existing)
        await this.save(migrated, true)
        result.overwritten.push(migrated.id)
      } else {
        await this.save(migrated, true)
        result.imported.push(migrated.id)
      }
    }
    return result
  }
}

export interface Snapshot<T> { id: string; projectId: string; label: string; createdAt: number; value: T }

export class SnapshotRepository<T> {
  async save(snapshot: Snapshot<T>): Promise<void> { await set(`rda-snapshot:${snapshot.projectId}:${snapshot.id}`, snapshot) }
  async list(projectId: string): Promise<Snapshot<T>[]> {
    const allKeys = await keys()
    const prefix = `rda-snapshot:${projectId}:`
    const snapshotKeys = allKeys.filter((key): key is string => typeof key === 'string' && key.startsWith(prefix))
    const snapshots = await Promise.all(snapshotKeys.map((key) => get<Snapshot<T>>(key)))
    return snapshots.filter((item): item is Snapshot<T> => Boolean(item)).sort((a, b) => b.createdAt - a.createdAt)
  }
}
