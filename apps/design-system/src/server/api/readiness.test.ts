import { describe, expect, it, vi } from 'vitest'
import { checkDesignApiReadiness } from './readiness'

describe('checkDesignApiReadiness', () => {
  it('retorna ready quando banco, schemas compartilhados, migrations e tabelas canônicas estão válidos', async () => {
    const execute = vi.fn()
      .mockResolvedValueOnce({ rows: [{ '?column?': 1 }] }) // SELECT 1
      .mockResolvedValueOnce({ rows: [{ db: 'prospector', role: 'prospector_app' }] })
      .mockResolvedValueOnce({ rows: [{ applied: true }] }) // design_schema_migrations
      .mockResolvedValueOnce({ rows: [{ applied: true }] }) // schema_migrations
      .mockResolvedValueOnce({ rows: [{ creatives_kind: 'r', theses_kind: 'r', projects_kind: 'r' }] })
      .mockResolvedValueOnce({ rows: [] }) // unified_creatives
      .mockResolvedValueOnce({ rows: [] }) // theses
      .mockResolvedValueOnce({ rows: [] }) // creative_projects

    const result = await checkDesignApiReadiness({ execute }, {
      NODE_ENV: 'production',
      DESIGN_SCHEMA: 'design',
      EDITORIAL_SCHEMA: 'editorial',
      EDITORIAL_THESIS_TABLE: 'theses',
    } as NodeJS.ProcessEnv)

    expect(result.status).toBe('ready')
    expect(result.observedDatabase).toBe('prospector')
    expect(result.role).toBe('prospector_app')
    expect(result.checks).toEqual({
      ping: 'ok',
      sharedConfig: 'ok',
      canonicalTables: 'ok',
    })
    expect(result.reasons).toEqual([])
  })

  it('reprova prontidão quando SELECT 1 passa mas o banco ou schemas estão desviados para rota_design/public', async () => {
    const execute = vi.fn()
      .mockResolvedValueOnce({ rows: [{ '?column?': 1 }] }) // SELECT 1 saudável
      .mockResolvedValueOnce({ rows: [{ db: 'rota_design', role: 'rota_design_app' }] })
      .mockResolvedValueOnce({ rows: [{ applied: true }] })
      .mockResolvedValueOnce({ rows: [{ applied: false }] })
      .mockResolvedValueOnce({ rows: [{ creatives_kind: 'v', theses_kind: null, projects_kind: 'r' }] })

    const result = await checkDesignApiReadiness({ execute }, {
      NODE_ENV: 'production',
      DESIGN_SCHEMA: 'public',
      EDITORIAL_SCHEMA: 'public',
      EDITORIAL_THESIS_TABLE: 'editorial_theses',
    } as NodeJS.ProcessEnv)

    expect(result.status).toBe('not_ready')
    expect(result.checks.ping).toBe('ok')
    expect(result.checks.sharedConfig).toBe('misconfigured')
    expect(result.checks.canonicalTables).toBe('unavailable')
    expect(result.reasons).toContain('design_schema_mismatch:public')
    expect(result.reasons).toContain('editorial_schema_mismatch:public')
    expect(result.reasons).toContain('database_mismatch:rota_design')
  })
})
