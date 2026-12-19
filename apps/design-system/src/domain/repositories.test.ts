import { describe, expect, it, vi, beforeEach } from 'vitest'

const store = new Map<string, unknown>()

vi.mock('idb-keyval', () => ({
  get: vi.fn(async (key: string) => store.get(key)),
  set: vi.fn(async (key: string, val: unknown) => { store.set(key, val) }),
  del: vi.fn(async (key: string) => { store.delete(key) }),
  keys: vi.fn(async () => [...store.keys()]),
}))

import { createProject } from './documents'
import { PROJECT_BACKUP_FORMAT, ProjectRepository } from './repositories'

describe('ProjectRepository backup export/import', () => {
  beforeEach(() => {
    store.clear()
  })

  it('exporta projetos locais e importa preservando conflitos sem sobrescrever por padrão', async () => {
    const repo = new ProjectRepository()
    const p1 = createProject('Projeto A')
    const p2 = createProject('Projeto B')
    await repo.save(p1, true)
    await repo.save(p2, true)

    const bundle = await repo.exportBundle()
    expect(bundle.format).toBe(PROJECT_BACKUP_FORMAT)
    expect(bundle.projects).toHaveLength(2)

    await repo.remove(p2.id)
    const editedP1 = { ...p1, name: 'Projeto A Editado', updatedAt: p1.updatedAt + 5000 }
    await repo.save(editedP1, true)

    const firstImport = await repo.importBundle(bundle)
    expect(firstImport.imported).toEqual([p2.id])
    expect(firstImport.overwritten).toEqual([])
    expect(firstImport.skippedConflicts).toHaveLength(1)
    expect(firstImport.skippedConflicts[0]?.id).toBe(p1.id)
    expect((await repo.load(p1.id))?.name).toBe('Projeto A Editado')

    const forcedImport = await repo.importBundle(bundle, { overwriteIds: [p1.id] })
    expect(forcedImport.overwritten).toEqual([p1.id])
    expect((await repo.load(p1.id))?.name).toBe('Projeto A')
  })

  it('recusa arquivo de backup com formato inválido', async () => {
    const repo = new ProjectRepository()
    await expect(repo.importBundle({ format: 'outro', projects: [] })).rejects.toThrow('Arquivo de backup inválido')
  })
})
