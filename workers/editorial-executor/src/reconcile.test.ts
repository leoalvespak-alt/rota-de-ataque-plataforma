import { describe, expect, it, vi } from 'vitest'
import { makeTaskRequest, type TaskExecutionContext } from '@plataforma/task-runtime'
import { createPublicationReconcileTaskHandler, matchRecentPost } from './reconcile.js'

const context: TaskExecutionContext = {
  runId: '10000000-0000-4000-8000-00000000000b',
  attempt: 1,
  checkpoint: null,
  signal: new AbortController().signal,
  saveCheckpoint: async () => undefined,
}

function request() {
  return makeTaskRequest('publication.reconcile', { publicationId: 'pub-1' }, { occurrenceKey: 'event-key-1' })
}

const creative = {
  id: 'pub-1',
  status: 'uncertain_result',
  editorial_state: 'uncertain_result',
  revision: 3,
  channel: 'instagram',
  caption: 'PMMG abre 90 vagas',
  title: 'Titulo',
  external_id: null,
}

const attempt = {
  id: 'attempt-1',
  container_id: 'container-abc',
  state: 'uncertain',
  started_at: new Date(Date.now() - 5 * 60_000).toISOString(),
}

function makePool(scenario: { creative?: Record<string, unknown>; attempt?: Record<string, unknown> | null }) {
  const calls: Array<{ sql: string; values: unknown[] }> = []
  const query = vi.fn(async (sql: string, values: unknown[] = []) => {
    calls.push({ sql, values })
    if (sql.includes('FROM editorial.unified_creatives WHERE id = $1::uuid')) {
      return { rows: [scenario.creative ?? creative], rowCount: 1 }
    }
    if (sql.includes('FROM editorial.publication_attempts')) {
      return { rows: scenario.attempt === null ? [] : [scenario.attempt ?? attempt], rowCount: 1 }
    }
    return { rows: [], rowCount: 1 }
  })
  return { query, calls }
}

describe('matchRecentPost', () => {
  it('casa apenas um post com texto idêntico e posterior ao início da tentativa', () => {
    const posts = [
      { id: 'a', text: 'PMMG abre 90 vagas', permalink: 'https://instagram.com/p/a', timestamp: new Date().toISOString() },
      { id: 'b', text: 'Outro assunto', permalink: null, timestamp: new Date().toISOString() },
    ]
    expect(matchRecentPost(posts, 'PMMG abre 90 vagas', null, attempt.started_at).map((post) => post.id)).toEqual(['a'])
  })

  it('descarta post anterior à janela da tentativa e legenda vazia', () => {
    const old = new Date(Date.now() - 6 * 3_600_000).toISOString()
    const posts = [{ id: 'a', text: 'PMMG abre 90 vagas', permalink: null, timestamp: old }]
    expect(matchRecentPost(posts, 'PMMG abre 90 vagas', null, attempt.started_at)).toEqual([])
    expect(matchRecentPost(posts, '', null, attempt.started_at)).toEqual([])
  })
})

describe('publication.reconcile task handler', () => {
  it('confirma publicação quando existe um único post correspondente no canal', async () => {
    const publisher = {
      recentPosts: vi.fn().mockResolvedValue([
        { id: 'media-9', text: 'PMMG abre 90 vagas', permalink: 'https://instagram.com/p/9', timestamp: new Date().toISOString() },
      ]),
    }
    const pool = makePool({})
    const result = await createPublicationReconcileTaskHandler(pool as never, { publisher: publisher as never })(request(), context)

    expect(result.result).toMatchObject({ ok: true, status: 'published', externalId: 'media-9', reconciled: true })
    expect(result.events?.[0]).toMatchObject({ eventType: 'publication.reconciled' })
    const sqls = pool.calls.map((call) => call.sql)
    const confirmSql = sqls.find((sql) => sql.includes("editorial_state = 'published'"))
    expect(confirmSql).toContain('editorial.editorial_state_transitions')
    expect(confirmSql).toContain("'uncertain_result'")
    expect(sqls.some((sql) => sql.includes("SET state = 'reconciled'"))).toBe(true)
    expect(sqls.some((sql) => sql.includes('publication.reconciled'))).toBe(true)
    // nenhuma escrita no provedor: reconcile nunca publica
    expect(publisher.recentPosts).toHaveBeenCalledWith('instagram', 25)
  })

  it('mantém incerto quando não há post correspondente (sem reenvio)', async () => {
    const publisher = { recentPosts: vi.fn().mockResolvedValue([{ id: 'x', text: 'outro', permalink: null, timestamp: new Date().toISOString() }]) }
    const pool = makePool({})
    const result = await createPublicationReconcileTaskHandler(pool as never, { publisher: publisher as never })(request(), context)
    expect(result.result).toMatchObject({ ok: false, reason: 'no_matching_post', reconciliationRequired: true })
    expect(pool.calls.some((call) => call.sql.includes("editorial_state = 'published'"))).toBe(false)
    expect(pool.calls.some((call) => call.values.some((value) => typeof value === 'string' && value.includes('candidateCount')))).toBe(true)
  })

  it('mantém incerto quando há mais de um candidato (ambíguo)', async () => {
    const now = new Date().toISOString()
    const publisher = {
      recentPosts: vi.fn().mockResolvedValue([
        { id: 'a', text: 'PMMG abre 90 vagas', permalink: null, timestamp: now },
        { id: 'b', text: 'PMMG abre 90 vagas', permalink: null, timestamp: now },
      ]),
    }
    const pool = makePool({})
    const result = await createPublicationReconcileTaskHandler(pool as never, { publisher: publisher as never })(request(), context)
    expect(result.result).toMatchObject({ ok: false, reason: 'ambiguous_matches', candidateCount: 2 })
    expect(pool.calls.some((call) => call.sql.includes("editorial_state = 'published'"))).toBe(false)
  })

  it('mantém incerto quando o canal está indisponível e registra o erro na tentativa', async () => {
    const publisher = { recentPosts: vi.fn().mockRejectedValue(new Error('Meta recent posts failed (401)')) }
    const pool = makePool({})
    const result = await createPublicationReconcileTaskHandler(pool as never, { publisher: publisher as never })(request(), context)
    expect(result.result).toMatchObject({ ok: false, reason: 'channel_unavailable' })
    expect(pool.calls.some((call) => call.values.some((value) => typeof value === 'string' && value.includes('reconcileError')))).toBe(true)
  })

  it('não reconcilia item já publicado e recusa item sem tentativa registrada', async () => {
    const publisher = { recentPosts: vi.fn() }
    const published = makePool({ creative: { ...creative, status: 'published', editorial_state: 'published' } })
    const publishedResult = await createPublicationReconcileTaskHandler(published as never, { publisher: publisher as never })(request(), context)
    expect(publishedResult.result).toMatchObject({ ok: true, alreadyPublished: true })
    expect(publisher.recentPosts).not.toHaveBeenCalled()

    const noAttempt = makePool({ attempt: null })
    const noAttemptResult = await createPublicationReconcileTaskHandler(noAttempt as never, { publisher: publisher as never })(request(), context)
    expect(noAttemptResult.result).toMatchObject({ ok: false, reason: 'no_attempt_recorded' })
  })
})
