import { describe, expect, it, vi } from 'vitest'
import { makeTaskRequest, type TaskExecutionContext } from '@plataforma/task-runtime'
import { createPublicationReconcileTaskHandler, matchRecentPost } from './reconcile.js'

const start = '2026-12-20T12:00:00Z'
const post = { id: 'remote-1', text: 'Legenda igual', permalink: null, timestamp: '2026-12-20T12:01:00Z' }
const creative = { id: 'creative', status: 'uncertain_result', editorial_state: 'uncertain_result',
  revision: 2, channel: 'instagram', caption: 'Legenda igual', title: null, schedule_generation: 'generation', account_id: 'account' }
const attempt = { id: 'attempt', container_id: 'container', external_id: null, remote_account_id: 'ig-1',
  account_id: 'account', revision: 2, schedule_generation: 'generation', state: 'uncertain', started_at: start }
const context = { runId: 'run', attempt: 1, signal: new AbortController().signal } as TaskExecutionContext
describe('publication reconciliation', () => {
  it('shows caption matches as candidates only after the attempt', () => {
    expect(matchRecentPost([post, { ...post, timestamp: '2026-12-19T12:00:00Z' }], '  legenda igual ', null, start)).toEqual([post])
  })
  it('does not confirm a caption match without a remote receipt', async () => {
    const query = vi.fn().mockResolvedValueOnce({ rows: [creative] }).mockResolvedValueOnce({ rows: [attempt] })
      .mockResolvedValueOnce({ rows: [{ role: 'actor', status: 'HEALTHY', remote_id: 'ig-1' }] })
      .mockResolvedValueOnce({ rows: [] })
    const publisher = { isAccountConfigured: () => true, recentPosts: vi.fn().mockResolvedValue([post]) }
    const handler = createPublicationReconcileTaskHandler({ query } as never, { publisher: publisher as never })
    const request = makeTaskRequest('publication.reconcile', { publicationId: 'creative' }, { occurrenceKey: 'test' })
    expect((await handler(request, context)).result).toMatchObject({
      reason: 'remote_id_unconfirmed', candidateCount: 1, reconciliationRequired: true,
    })
    expect(query.mock.calls.some(([sql]) => String(sql).includes('WITH eligible'))).toBe(false)
  })
  it('refuses a changed account or schedule without contacting Meta', async () => {
    const query = vi.fn().mockResolvedValueOnce({ rows: [creative] })
      .mockResolvedValueOnce({ rows: [{ ...attempt, schedule_generation: 'old' }] })
    const recentPosts = vi.fn()
    const handler = createPublicationReconcileTaskHandler({ query } as never, { publisher: { recentPosts } as never })
    const request = makeTaskRequest('publication.reconcile', { publicationId: 'creative' }, { occurrenceKey: 'test' })
    expect((await handler(request, context)).result).toMatchObject({ reason: 'attempt_mismatch' })
    expect(recentPosts).not.toHaveBeenCalled()
  })
})
