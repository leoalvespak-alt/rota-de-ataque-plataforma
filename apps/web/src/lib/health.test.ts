import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_EXPECTED_MIGRATION, checkProspectorReadiness, expectedMigrationApplied, taskRuntimeHealth } from './health'

describe('health migrations', () => {
  it('expects the current runtime migration by default', () => {
    expect(DEFAULT_EXPECTED_MIGRATION).toBe('0061_editorial_workflow_safety')
  })
})

describe('expectedMigrationApplied', () => {
  it('exige a migration esperada no ledger, não apenas a existência da tabela', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [{ applied: false }] })

    await expect(expectedMigrationApplied({ query }, '0035_reconcile_automation_runtime')).resolves.toBe(false)
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('WHERE version = $1'),
      ['0035_reconcile_automation_runtime'],
    )
  })
})

describe('checkProspectorReadiness', () => {
  it('aprova readiness quando banco, migration, schema editorial e tabelas canônicas estão válidos', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [{ '?column?': 1 }] })
      .mockResolvedValueOnce({ rows: [{ applied: true }] })
      .mockResolvedValueOnce({ rows: [{ db: 'prospector', role: 'prospector_app' }] })
      .mockResolvedValueOnce({ rows: [{ creatives_kind: 'r', theses_kind: 'r' }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })

    const result = await checkProspectorReadiness({ query }, {
      NODE_ENV: 'production',
      EDITORIAL_SCHEMA: 'editorial',
      EXPECTED_DB_MIGRATION: '0061_editorial_workflow_safety',
    } as NodeJS.ProcessEnv)

    expect(result.ok).toBe(true)
    expect(result.status).toBe('ready')
    expect(result.dependencies).toEqual({
      database: 'ok',
      migrations: 'ok',
      sharedSchema: 'ok',
      canonicalTables: 'ok',
    })
    expect(result.details?.reasons).toEqual([])
  })

  it('reprova readiness mesmo com SELECT 1 saudável quando EDITORIAL_SCHEMA está desviado para public', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [{ '?column?': 1 }] })
      .mockResolvedValueOnce({ rows: [{ applied: true }] })
      .mockResolvedValueOnce({ rows: [{ db: 'prospector', role: 'prospector_app' }] })
      .mockResolvedValueOnce({ rows: [{ creatives_kind: 'v', theses_kind: 'v' }] })

    const result = await checkProspectorReadiness({ query }, {
      NODE_ENV: 'production',
      EDITORIAL_SCHEMA: 'public',
      EXPECTED_DB_MIGRATION: '0061_editorial_workflow_safety',
    } as NodeJS.ProcessEnv)

    expect(result.ok).toBe(false)
    expect(result.status).toBe('degraded')
    expect(result.dependencies?.database).toBe('ok')
    expect(result.dependencies?.sharedSchema).toBe('error')
    expect(result.dependencies?.canonicalTables).toBe('error')
    expect(result.details?.reasons).toContain('editorial_schema_mismatch:public')
    expect(result.details?.reasons).toContain('canonical_base_tables_missing_or_view:public')
  })
})

describe('taskRuntimeHealth', () => {
  it('reports persisted queue states and configured schedules', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [{ accepted: 2, running: 1, retry_scheduled: 3, failed_last_24h: 1, overdue: 2, stale_running: 1 }] })
      .mockResolvedValueOnce({ rows: [
        { task_name: 'news-radar.daily', destination: 'cloud-run', cadence: 'daily', enabled: false },
        { task_name: 'publication.due', destination: 'local', cadence: 'schedule-time', enabled: true },
      ] })

    await expect(taskRuntimeHealth({ query })).resolves.toEqual({
      runs: { accepted: 2, running: 1, retryScheduled: 3, failedLast24h: 1, overdue: 2, staleRunning: 1 },
      schedules: {
        total: 2,
        enabled: 1,
        disabled: 1,
        entries: [
          { taskName: 'news-radar.daily', destination: 'cloud-run', cadence: 'daily', enabled: false },
          { taskName: 'publication.due', destination: 'local', cadence: 'schedule-time', enabled: true },
        ],
      },
    })
    expect(query.mock.calls[0]?.[0]).toContain('task_runs')
    expect(query.mock.calls[1]?.[0]).toContain('task_schedules')
  })
})
