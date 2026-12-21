import { describe, expect, it, vi } from 'vitest'
import { makeTaskRequest, type TaskExecutionContext } from '@plataforma/task-runtime'
import { createInboxMessageTaskHandler, createInboxRetentionCleanupTaskHandler } from './inbox.js'
import { createInboxReplyTaskHandler } from './inbox-reply.js'

const eventId = '550e8400-e29b-41d4-a716-446655440000'
const context: TaskExecutionContext = {
  runId: 'run-1',
  attempt: 1,
  checkpoint: null,
  signal: new AbortController().signal,
  saveCheckpoint: async () => undefined,
}

describe('editorial inbox task handlers', () => {
  it('uses the linked Page for Facebook Login Direct replies and skips a replay', async () => {
    vi.stubEnv('META_GRAPH_BASE_URL', 'https://graph.facebook.com')
    vi.stubEnv('META_API_VERSION', 'v26.0')
    vi.stubEnv('META_INSTAGRAM_ACCOUNT_ID', 'instagram-account')
    vi.stubEnv('META_FACEBOOK_PAGE_ID', 'linked-page')
    vi.stubEnv('META_PAGE_ACCESS_TOKEN', 'page-fixture')
    vi.stubEnv('META_INSTAGRAM_ACCESS_TOKEN', 'ig-fixture')
    vi.stubEnv('META_INBOX_REPLIES_ENABLED', 'true')
    try {
      const query = vi.fn()
        .mockResolvedValueOnce({ rows: [{ sender_external_id: 'sender', account_external_id: 'instagram-account', reply_draft: 'Olá' }] })
        .mockResolvedValueOnce({ rowCount: 1 })
        .mockResolvedValue({ rows: [], rowCount: 0 })
      const requester = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ message_id: 'receipt' }))
      const handler = createInboxReplyTaskHandler({ query } as never, requester)
      const request = makeTaskRequest('inbox.reply', { eventId, version: 2 }, { occurrenceKey: eventId })

      expect((await handler(request, context)).result).toMatchObject({ state: 'sent', externalId: 'receipt' })
      expect(requester).toHaveBeenCalledWith('https://graph.facebook.com/v26.0/linked-page/messages', expect.objectContaining({
        headers: expect.objectContaining({ authorization: 'Bearer page-fixture' }),
        body: JSON.stringify({ recipient: { id: 'sender' }, message: { text: 'Olá' }, messaging_type: 'RESPONSE' }),
      }))
      expect((await handler(request, context)).result).toMatchObject({ skipped: true })
      expect(requester).toHaveBeenCalledOnce()
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('routes events to human review while the JEV credential is pending', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [{ id: eventId }], rowCount: 1 })
    const handler = createInboxMessageTaskHandler({ query } as never)
    const result = await handler(makeTaskRequest('inbox.message', { eventId }, { occurrenceKey: eventId }), context)

    expect(query).toHaveBeenCalledWith(expect.stringContaining("status='needs_human_review'"), [eventId])
    expect(query).toHaveBeenCalledWith(expect.stringContaining("triage_reason='jev_credential_pending'"), [eventId])
    expect(result.result).toMatchObject({ eventId, status: 'needs_human_review', reason: 'jev_credential_pending' })
  })

  it('keeps an already processed inbox status on task replay', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [], rowCount: 0 })
      .mockResolvedValueOnce({ rows: [{ status: 'resolved' }], rowCount: 1 })
    const handler = createInboxMessageTaskHandler({ query } as never)
    const result = await handler(makeTaskRequest('inbox.message', { eventId }, { occurrenceKey: eventId }), context)

    expect(result.result).toMatchObject({ eventId, status: 'resolved', idempotent: true })
  })

  it('redacts expired text and later removes dedup records in bounded batches', async () => {
    const clientQuery = vi.fn()
      .mockResolvedValueOnce({ rows: [], rowCount: null })
      .mockResolvedValueOnce({ rows: [{ id: 'a' }, { id: 'b' }], rowCount: 2 })
      .mockResolvedValueOnce({ rows: [{ id: 'c' }], rowCount: 1 })
      .mockResolvedValueOnce({ rows: [], rowCount: null })
    const release = vi.fn()
    const handler = createInboxRetentionCleanupTaskHandler({
      query: vi.fn(),
      connect: async () => ({ query: clientQuery, release }),
    } as never)
    const result = await handler(makeTaskRequest('inbox.retention.cleanup', {}, { occurrenceKey: 'manual-cleanup-1' }), context)

    expect(clientQuery.mock.calls[1]?.[0]).toContain('text_content=NULL')
    expect(clientQuery.mock.calls[1]?.[0]).toContain('personal_data_expires_at <= now()')
    expect(clientQuery.mock.calls[2]?.[0]).toContain('dedupe_expires_at <= now()')
    expect(clientQuery.mock.calls[1]?.[0]).toContain('LIMIT 500')
    expect(clientQuery.mock.calls[2]?.[0]).toContain('LIMIT 500')
    expect(clientQuery.mock.calls.map(([sql]) => sql)).toEqual(['BEGIN', expect.any(String), expect.any(String), 'COMMIT'])
    expect(result.result).toEqual({ redacted: 2, deleted: 1 })
    expect(release).toHaveBeenCalledOnce()
  })
})
