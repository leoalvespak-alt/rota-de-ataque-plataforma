import { describe, expect, it, vi } from 'vitest'
import { makeTaskRequest, type TaskExecutionContext } from '@plataforma/task-runtime'
import { createPublicationDueTaskHandler, resolveApprovedFormat } from './publication.js'

const time = '2026-12-20T12:00:00.000Z'
const row = { id: 'creative', channel: 'instagram', format: 'instagram_feed', status: 'scheduled',
  editorial_state: 'scheduled', revision: 3, approved_revision: 3, approved_by: 'operator',
  scheduled_for: time, account_id: 'account', schedule_generation: 'generation', caption: 'Texto' }
const payload = { publicationId: row.id, revision: 3, scheduleGeneration: 'generation',
  scheduledFor: time, accountId: 'account', channel: row.channel, format: row.format }
const context = { runId: 'run', attempt: 1, signal: new AbortController().signal } as TaskExecutionContext
function request(overrides = {}) {
  return makeTaskRequest('publication.due', { ...payload, ...overrides }, {
    itemId: row.id, accountId: row.account_id, revisionId: 'revision-3', scheduleTime: time, occurrenceKey: 'generation',
  })
}
describe('publication.due guards', () => {
  it('rejects an older schedule before any external request', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [row] })
    const publish = vi.fn()
    const handler = createPublicationDueTaskHandler({ query } as never, { publisher: { publish } as never, now: () => new Date(time) })
    expect((await handler(request({ scheduleGeneration: 'old' }), context)).result)
      .toMatchObject({ reason: 'superseded_or_not_due' })
    expect(query).toHaveBeenCalledOnce()
    expect(publish).not.toHaveBeenCalled()
  })
  it('blocks stale approval and disabled account controls', async () => {
    const query = vi.fn().mockResolvedValueOnce({ rows: [{ ...row, approved_revision: 2 }] })
      .mockResolvedValueOnce({ rows: [row] }).mockResolvedValueOnce({ rows: [{ enabled: false }] })
    const handler = createPublicationDueTaskHandler({ query } as never, { now: () => new Date(time) })
    expect((await handler(request(), context)).result).toMatchObject({ blockedReason: 'stale_approval' })
    expect((await handler(request(), context)).result).toMatchObject({ blockedReason: 'channel_not_enabled' })
  })
  it('rejects a future schedule and an uncertain result', async () => {
    const query = vi.fn().mockResolvedValueOnce({ rows: [row] })
      .mockResolvedValueOnce({ rows: [{ ...row, status: 'uncertain_result', editorial_state: 'uncertain_result' }] })
    const future = createPublicationDueTaskHandler({ query } as never, { now: () => new Date('2026-12-20T11:00:00Z') })
    expect((await future(request(), context)).result).toMatchObject({ reason: 'superseded_or_not_due' })
    const due = createPublicationDueTaskHandler({ query } as never, { now: () => new Date(time) })
    expect((await due(request(), context)).result).toMatchObject({ reconciliationRequired: true })
  })
  it('accepts only verified format aliases', () => {
    expect(resolveApprovedFormat('instagram', 'carrossel')).toBe('instagram_carousel')
    expect(resolveApprovedFormat('instagram', 'story')).toBeNull()
    expect(resolveApprovedFormat('threads', 'threads_text')).toBe('threads_text')
  })
})
