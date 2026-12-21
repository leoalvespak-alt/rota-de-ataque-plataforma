import { randomUUID } from 'node:crypto'
import { Pool } from 'pg'
import { describe, expect, it, vi } from 'vitest'
import { extractFactualPacket } from '@plataforma/shared'
import { makeTaskRequest, type TaskExecutionContext } from '@plataforma/task-runtime'
import { applyEditorialCommand } from '../../../apps/web/src/lib/editorial-command.js'
import { createPublicationDueTaskHandler } from './publication.js'

const url = process.env.TEST_EDITORIAL_DATABASE_URL
describe.skipIf(!url)('publication lifecycle on PostgreSQL', () => {
  it('supersedes old schedules and settles one send against the bound account', async () => {
    const admin = new Pool({ connectionString: url })
    const pool = new Pool({ connectionString: url, options: '-c role=prospector_app' })
    const accountId = randomUUID(), otherAccount = randomUUID(), id = randomUUID()
    const caption = 'Edital publicado para 20 vagas.'
    const packet = extractFactualPacket({ title: caption, sourceUrl: 'https://example.org/edital',
      sourceName: 'Diário oficial', contentHash: 'a'.repeat(64), publishedAt: new Date().toISOString() })
    try {
      await admin.query(`INSERT INTO public.accounts(id,username,role,status,threads_user_id)
        VALUES($1,$2,'actor','HEALTHY','qa-threads-1'),($3,$4,'actor','HEALTHY','qa-threads-2')`,
      [accountId,`qa-${accountId}`,otherAccount,`qa-${otherAccount}`])
      await admin.query(`INSERT INTO editorial.publication_channel_controls(channel,account_id,enabled)
        VALUES('threads',$1,true),('threads',$2,true)`, [accountId,otherAccount])
      await admin.query(`INSERT INTO editorial.unified_creatives(id,title,caption,channel,format,status,editorial_state,
        revision,approved_revision,approved_by,account_id,copy_data)
        VALUES($1,$2,$2,'threads','threads_text','ready','ready_for_queue',1,1,'qa-operator',$3,$4::jsonb)`,
      [id,caption,accountId,JSON.stringify({ factualPacket: packet })])
      const schedule = async (command: 'schedule' | 'reschedule', time: string) => {
        const result = await applyEditorialCommand(pool, { creativeId: id, actorId: 'qa-operator',
          body: { command, expectedRevision: 1, scheduledFor: time, timezone: 'America/Sao_Paulo' } })
        if (!result.ok) throw new Error(`${result.code}: ${result.message}`)
        return (await pool.query<{ id: string; payload: Record<string, unknown>; revision_id: string }>(
          'SELECT id,payload,revision_id FROM editorial.task_runs WHERE idempotency_key=$1', [result.scheduledTaskKey])).rows[0]!
      }
      const first = await schedule('schedule', new Date(Date.now() + 3600000).toISOString())
      const due = new Date(Date.now() + 3500).toISOString()
      const second = await schedule('reschedule', due)
      expect(first.revision_id).not.toBe(second.revision_id)
      const publish = vi.fn(async (input: { externalAccountId: string; onContainerCreated: (id: string) => Promise<void> }) => {
        expect(input.externalAccountId).toBe('qa-threads-1')
        await input.onContainerCreated('container-qa')
        return { status: 'published', externalId: 'remote-qa', permalink: null, attempts: 2 }
      })
      const publisher = { isAccountConfigured: (_channel: string, remote: string) => remote === 'qa-threads-1', publish }
      const handler = createPublicationDueTaskHandler(pool, { publisher: publisher as never })
      const request = (task: typeof first) => makeTaskRequest('publication.due', task.payload, {
        itemId: id, accountId, revisionId: task.revision_id, scheduleTime: String(task.payload.scheduledFor),
      })
      const context = (runId: string) => ({ runId, attempt: 1, signal: new AbortController().signal }) as TaskExecutionContext
      const cancelledId = randomUUID()
      await admin.query(`INSERT INTO editorial.unified_creatives(id,title,caption,channel,format,status,editorial_state,
        revision,approved_revision,approved_by,account_id,copy_data)
        VALUES($1,$2,$2,'threads','threads_text','ready','ready_for_queue',1,1,'qa-operator',$3,$4::jsonb)`,
      [cancelledId,caption,accountId,JSON.stringify({ factualPacket: packet })])
      const scheduled = await applyEditorialCommand(pool, { creativeId: cancelledId, actorId: 'qa-operator',
        body: { command: 'schedule', expectedRevision: 1, scheduledFor: new Date(Date.now() + 3600000).toISOString(), timezone: 'America/Sao_Paulo' } })
      if (!scheduled.ok) throw new Error(scheduled.message)
      const cancelledTask = (await pool.query<{ id: string; payload: Record<string, unknown>; revision_id: string }>(
        'SELECT id,payload,revision_id FROM editorial.task_runs WHERE idempotency_key=$1', [scheduled.scheduledTaskKey])).rows[0]!
      const cancelled = await applyEditorialCommand(pool, { creativeId: cancelledId, actorId: 'qa-operator',
        body: { command: 'cancel', expectedRevision: 1, reason: 'Cancelamento de QA antes do claim' } })
      expect(cancelled.ok).toBe(true)
      const staleRequest = makeTaskRequest('publication.due', cancelledTask.payload, { itemId: cancelledId, accountId,
        revisionId: cancelledTask.revision_id, scheduleTime: String(cancelledTask.payload.scheduledFor) })
      expect((await handler(staleRequest, context(cancelledTask.id))).result).toMatchObject({ reason: 'superseded_or_not_due' })
      expect(publish).not.toHaveBeenCalled()
      expect((await handler(request(first), context(first.id))).result).toMatchObject({ reason: 'superseded_or_not_due' })
      await new Promise(resolve => setTimeout(resolve, Math.max(0, Date.parse(due) - Date.now() + 100)))
      expect((await handler(request(second), context(second.id))).result).toMatchObject({ ok: true, mediaId: 'remote-qa' })
      expect((await handler(request(second), context(second.id))).result).toMatchObject({ alreadyPublished: true })
      expect(publish).toHaveBeenCalledOnce()
      const settled = (await pool.query(`SELECT c.editorial_state,a.state,a.external_id,a.container_id
        FROM editorial.unified_creatives c JOIN editorial.publication_attempts a ON a.creative_id=c.id WHERE c.id=$1`, [id])).rows[0]
      expect(settled).toMatchObject({ editorial_state: 'published', state: 'published', external_id: 'remote-qa', container_id: 'container-qa' })
    } finally { await pool.end(); await admin.end() }
  }, 30000)
})
