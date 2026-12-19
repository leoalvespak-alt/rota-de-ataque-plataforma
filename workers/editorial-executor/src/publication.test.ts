import { describe, expect, it, vi } from 'vitest'
import { makeTaskRequest, type TaskExecutionContext } from '@plataforma/task-runtime'
import { createPublicationDueTaskHandler } from './publication.js'

const context: TaskExecutionContext = {
  runId: '10000000-0000-4000-8000-00000000000a',
  attempt: 1,
  checkpoint: null,
  signal: new AbortController().signal,
  saveCheckpoint: async () => undefined,
}

const scheduledRow = {
  id: 'pub-1',
  channel: 'instagram',
  caption: 'Legenda',
  title: 'Titulo',
  status: 'scheduled',
  editorial_state: 'scheduled',
  revision: 2,
  approved_by: 'operator-1',
  approved_revision: 2,
  scheduled_for: new Date().toISOString(),
  image_url: 'https://cdn.example/cover.png',
  media_manifest: [],
}

function request(extra: Record<string, unknown> = {}) {
  return makeTaskRequest('publication.due', { publicationId: 'pub-1', revision: 2, ...extra }, {
    scheduleTime: new Date().toISOString(),
    accountId: '10000000-0000-4000-8000-000000000001',
    itemId: '20000000-0000-4000-8000-000000000001',
    revisionId: '30000000-0000-4000-8000-000000000001',
  })
}

interface PoolScenario {
  creative?: Record<string, unknown>
  fingerprint?: string | null
  covered?: boolean
  channelEnabled?: boolean
  openAttempt?: boolean
  attemptId?: string | null
}

function makePool(scenario: PoolScenario) {
  const calls: Array<{ sql: string; values: unknown[] }> = []
  const query = vi.fn(async (sql: string, values: unknown[] = []) => {
    calls.push({ sql, values })
    if (sql.includes('SELECT opp.evidence')) {
      return { rows: [{ fingerprint: scenario.fingerprint ?? null }], rowCount: 1 }
    }
    if (sql.includes('FROM editorial.pauta_registry')) {
      return scenario.covered ? { rows: [{ id: 'pauta-1' }], rowCount: 1 } : { rows: [], rowCount: 0 }
    }
    if (sql.includes('FROM editorial.publication_channel_controls')) {
      return { rows: [{ enabled: scenario.channelEnabled ?? true }], rowCount: 1 }
    }
    if (sql.includes('FROM editorial.publication_attempts') && sql.includes("state = 'started'")) {
      return scenario.openAttempt ? { rows: [{ id: 'attempt-open' }], rowCount: 1 } : { rows: [], rowCount: 0 }
    }
    if (sql.includes('INSERT INTO editorial.publication_attempts(')) {
      return { rows: [{ attempt_id: scenario.attemptId === undefined ? 'attempt-1' : scenario.attemptId }], rowCount: 1 }
    }
    if (sql.includes('SELECT id, channel, caption')) {
      return { rows: [scenario.creative ?? scheduledRow], rowCount: 1 }
    }
    return { rows: [], rowCount: 1 }
  })
  return { query, calls }
}

describe('publication.due task handler', () => {
  it('publishes approved rows, grava a tentativa antes do envio e registra recibo e trilha', async () => {
    const publisher = {
      publish: vi.fn().mockResolvedValue({
        channel: 'instagram', status: 'published', externalId: 'media-1', permalink: 'https://instagram.com/p/1', error: null, attempts: 2,
      }),
    }
    const pool = makePool({})
    const handler = createPublicationDueTaskHandler(pool as never, { publisher: publisher as never })
    const result = await handler(request(), context)

    expect(publisher.publish).toHaveBeenCalledWith(expect.objectContaining({
      channel: 'instagram', caption: 'Legenda', approvedBy: 'operator-1', idempotencyKey: request().idempotencyKey,
    }))
    const sqls = pool.calls.map((call) => call.sql)
    // tentativa persistida ANTES da chamada externa
    const attemptIndex = sqls.findIndex((sql) => sql.includes('INSERT INTO editorial.publication_attempts('))
    expect(attemptIndex).toBeGreaterThan(-1)
    expect(sqls[attemptIndex]).toContain("editorial_state = 'dispatching'")
    // estado canônico + trilha na mesma instrução
    const publishedSql = sqls.find((sql) => sql.includes("status='published'"))
    expect(publishedSql).toContain("editorial_state='published'")
    expect(publishedSql).toContain('editorial.editorial_state_transitions')
    expect(publishedSql).toContain('external_permalink')
    expect(sqls.some((sql) => sql.includes('publication.published'))).toBe(true)
    expect(sqls.some((sql) => sql.includes("SET state = 'published'"))).toBe(true)
    expect(result.result).toMatchObject({ ok: true, mediaId: 'media-1' })
    expect(result.events?.[0]).toMatchObject({ eventType: 'publication.published' })
  })

  it('is idempotent for already published rows', async () => {
    const publisher = { publish: vi.fn() }
    const pool = makePool({ creative: { ...scheduledRow, status: 'published', editorial_state: 'published' } })
    const result = await createPublicationDueTaskHandler(pool as never, { publisher: null })(request(), context)
    expect(result.result).toMatchObject({ ok: true, alreadyPublished: true })
    expect(publisher.publish).not.toHaveBeenCalled()
  })

  it('refuses rows without approval and fails closed on Meta errors', async () => {
    const pool = makePool({ creative: { ...scheduledRow, approved_by: '  ' } })
    await expect(createPublicationDueTaskHandler(pool as never, { publisher: null })(request(), context))
      .rejects.toThrow('needs approval')

    const failing = { publish: vi.fn().mockResolvedValue({ channel: 'instagram', status: 'failed', externalId: null, error: 'bad', attempts: 1 }) }
    const pool2 = makePool({})
    await expect(createPublicationDueTaskHandler(pool2 as never, { publisher: failing as never })(request(), context))
      .rejects.toThrow('Meta publish failed')
    // a tentativa fica registrada como falha
    expect(pool2.calls.some((call) => call.sql.includes("SET state = 'failed'"))).toBe(true)
  })

  it('rejects reposts of already posted pautas', async () => {
    const failing = { publish: vi.fn() }
    const pool = makePool({ fingerprint: 'fp-1', covered: true })
    const result = await createPublicationDueTaskHandler(pool as never, { publisher: failing as never })(request(), context)
    expect(failing.publish).not.toHaveBeenCalled()
    expect(result.result).toMatchObject({ ok: true, duplicateOfPosted: true })
  })

  it('transitions uncertain remote outcomes to reconciliation state without throwing', async () => {
    const uncertainPublisher = {
      publish: vi.fn().mockResolvedValue({
        channel: 'instagram',
        status: 'unknown',
        externalId: null,
        reconciliationId: 'container-xyz',
        error: 'timeout after publish POST',
        attempts: 2,
      }),
    }
    const pool = makePool({})
    const result = await createPublicationDueTaskHandler(pool as never, { publisher: uncertainPublisher as never })(request(), context)

    expect(result.result).toMatchObject({
      ok: false,
      status: 'uncertain_result',
      reconciliationId: 'container-xyz',
      reconciliationRequired: true,
    })
    const uncertainSql = pool.calls.map((call) => call.sql).find((sql) => sql.includes("status = 'uncertain_result'"))
    expect(uncertainSql).toContain("editorial_state = 'uncertain_result'")
    expect(uncertainSql).toContain('editorial.editorial_state_transitions')
    expect(pool.calls.some((call) => call.sql.includes("SET state = 'uncertain'") && call.values.includes('container-xyz'))).toBe(true)
    expect(result.events?.[0]).toMatchObject({ eventType: 'publication.uncertain' })
  })

  it('skips re-publishing items already in uncertain_result and rejects unsupported channels', async () => {
    const publisher = { publish: vi.fn() }
    const poolUncertain = makePool({ creative: { ...scheduledRow, status: 'uncertain_result', editorial_state: 'uncertain_result' } })
    const resultUncertain = await createPublicationDueTaskHandler(poolUncertain as never, { publisher: publisher as never })(request(), context)
    expect(publisher.publish).not.toHaveBeenCalled()
    expect(resultUncertain.result).toMatchObject({ status: 'uncertain_result', reconciliationRequired: true })

    const poolUnsupported = makePool({ creative: { ...scheduledRow, channel: 'tiktok' } })
    await expect(createPublicationDueTaskHandler(poolUnsupported as never, { publisher: publisher as never })(request(), context))
      .rejects.toThrow('Unsupported publication channel: tiktok')
  })

  it('bloqueia envio quando o canal/conta não está habilitado (kill switch)', async () => {
    const publisher = { publish: vi.fn() }
    const pool = makePool({ channelEnabled: false })
    const result = await createPublicationDueTaskHandler(pool as never, { publisher: publisher as never })(request(), context)
    expect(publisher.publish).not.toHaveBeenCalled()
    expect(result.result).toMatchObject({ ok: false, status: 'blocked', blockedReason: 'channel_not_enabled' })
    expect(result.events?.[0]).toMatchObject({ eventType: 'publication.blocked' })
    expect(pool.calls.some((call) => call.sql.includes('INSERT INTO editorial.publication_attempts('))).toBe(false)
  })

  it('não publica item vencido: marca expired com trilha e motivo', async () => {
    const publisher = { publish: vi.fn() }
    const overdue = new Date(Date.now() - 3 * 3_600_000).toISOString()
    const pool = makePool({ creative: { ...scheduledRow, scheduled_for: overdue } })
    const result = await createPublicationDueTaskHandler(pool as never, { publisher: publisher as never })(request(), context)
    expect(publisher.publish).not.toHaveBeenCalled()
    expect(result.result).toMatchObject({ ok: false, status: 'expired', expired: true })
    const expireSql = pool.calls.map((call) => call.sql).find((sql) => sql.includes("to_state, command") && sql.includes("'expire'"))
    expect(expireSql).toContain("status = 'expired'")
    expect(expireSql).toContain('editorial.editorial_state_transitions')
    expect(result.events?.[0]).toMatchObject({ eventType: 'publication.expired' })
  })

  it('bloqueia envio quando a aprovação é de uma revisão anterior', async () => {
    const publisher = { publish: vi.fn() }
    const pool = makePool({ creative: { ...scheduledRow, revision: 4, approved_revision: 2 } })
    const result = await createPublicationDueTaskHandler(pool as never, { publisher: publisher as never })(
      request({ revision: 4 }),
      context,
    )
    expect(publisher.publish).not.toHaveBeenCalled()
    expect(result.result).toMatchObject({ ok: false, status: 'blocked', blockedReason: 'stale_approval' })
    expect(result.events?.[0]).toMatchObject({ eventType: 'publication.blocked' })
  })

  it('trata tentativa anterior sem desfecho como resultado incerto em vez de repetir o envio', async () => {
    const publisher = { publish: vi.fn() }
    const pool = makePool({ openAttempt: true })
    const result = await createPublicationDueTaskHandler(pool as never, { publisher: publisher as never })(request(), context)
    expect(publisher.publish).not.toHaveBeenCalled()
    expect(result.result).toMatchObject({ ok: false, status: 'uncertain_result', reconciliationRequired: true })
    expect(pool.calls.some((call) => call.sql.includes("editorial_state = 'uncertain_result'"))).toBe(true)
  })
})
