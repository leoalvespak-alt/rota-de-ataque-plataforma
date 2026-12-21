import { randomUUID } from 'node:crypto'
import { createDatabase } from '@plataforma/db'
import { makeTaskRequest } from '@plataforma/task-runtime'
import { PostgresTaskRunStore, type TaskSqlPool } from '@plataforma/task-runtime/postgres-store'
import { EditorialTaskSupervisor } from '@plataforma/task-runtime/supervisor'
import { createNewsRadarTaskHandler } from '@plataforma/worker-news-radar/runtime'
import { createInboxMessageTaskHandler, createInboxRetentionCleanupTaskHandler } from './inbox.js'
import { createPublicationDueTaskHandler } from './publication.js'
import { createSlotComposeTaskHandler } from './slot-compose.js'
import { createCreativeRenderTaskHandler } from './creative-render.js'
import { createInboxReplyTaskHandler } from './inbox-reply.js'
import { createPerformanceSyncTaskHandler } from './performance-sync.js'
import { createEditorialBatchTaskHandler } from './editorial-batch.js'
import { createExpirySweepTaskHandler } from './expiry.js'
import { createPublicationReconcileTaskHandler } from './reconcile.js'

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) throw new Error('DATABASE_URL is required')

const { pool } = createDatabase(databaseUrl)
const store = new PostgresTaskRunStore(pool as unknown as TaskSqlPool)
const owner = `${process.env.HOSTNAME ?? 'editorial-executor'}:${process.pid}:${randomUUID()}`
const supervisor = new EditorialTaskSupervisor(store, {
  owner,
  handlers: {
    'news-radar.daily': createNewsRadarTaskHandler(pool),
    'editorial-batch.15day': createEditorialBatchTaskHandler(pool),
    'editorial.expiry.sweep': createExpirySweepTaskHandler(pool),
    'publication.reconcile': createPublicationReconcileTaskHandler(pool),
    'slot.compose': createSlotComposeTaskHandler(pool),
    'creative.render': createCreativeRenderTaskHandler(pool),
    'inbox.reply': createInboxReplyTaskHandler(pool),
    'performance.sync': createPerformanceSyncTaskHandler(pool),
    'publication.due': createPublicationDueTaskHandler(pool),
    'inbox.message': createInboxMessageTaskHandler(pool),
    'inbox.retention.cleanup': createInboxRetentionCleanupTaskHandler(pool),
  },
  outboxHandlers: {
    'news-radar.completed': async event => console.info(JSON.stringify({ eventKey: event.eventKey, eventType: event.eventType, payload: event.payload })),
    'editorial-batch.completed': async event => console.info(JSON.stringify({ eventKey: event.eventKey, eventType: event.eventType, payload: event.payload })),
    'editorial-batch.paused': async event => console.info(JSON.stringify({ eventKey: event.eventKey, eventType: event.eventType, payload: event.payload })),
    'editorial-batch.cancelled': async event => console.info(JSON.stringify({ eventKey: event.eventKey, eventType: event.eventType, payload: event.payload })),
    'editorial-batch.failed': async event => console.error(JSON.stringify({ eventKey: event.eventKey, eventType: event.eventType, payload: event.payload })),
    'slot.compose.completed': async event => console.info(JSON.stringify({ eventKey: event.eventKey, eventType: event.eventType, payload: event.payload })),
    'publication.published': async event => console.info(JSON.stringify({ eventKey: event.eventKey, eventType: event.eventType, payload: event.payload })),
    'publication.uncertain': async event => {
      console.warn(JSON.stringify({ eventKey: event.eventKey, eventType: event.eventType, payload: event.payload }))
      // Resultado incerto agenda reconciliação (leitura do canal) sem reenviar a publicação.
      const payload = event.payload as { publicationId?: string }
      if (!payload.publicationId) return
      const delayMs = Number(process.env.PUBLICATION_RECONCILE_DELAY_MINUTES ?? 10) * 60_000
      const scheduledTime = new Date(Date.now() + (Number.isFinite(delayMs) && delayMs >= 0 ? delayMs : 600_000)).toISOString()
      await store.enqueue(makeTaskRequest('publication.reconcile', { publicationId: payload.publicationId }, {
        occurrenceKey: event.eventKey,
        scheduleTime: scheduledTime,
        itemId: payload.publicationId,
      }))
      console.info(JSON.stringify({ event: 'publication.reconcile.scheduled', publicationId: payload.publicationId, scheduledTime }))
    },
    'publication.reconciled': async event => console.info(JSON.stringify({ eventKey: event.eventKey, eventType: event.eventType, payload: event.payload })),
    'publication.failed': async event => console.warn(JSON.stringify({ eventKey: event.eventKey, eventType: event.eventType, payload: event.payload })),
    'publication.reconcile.pending': async event => {
      const payload = event.payload as { publicationId?: string; checks?: number }
      if (!payload.publicationId || !payload.checks) return
      await store.enqueue(makeTaskRequest('publication.reconcile', payload, {
        occurrenceKey: event.eventKey, itemId: payload.publicationId,
      }))
    },
    'publication.blocked': async event => console.warn(JSON.stringify({ eventKey: event.eventKey, eventType: event.eventType, payload: event.payload })),
    'publication.expired': async event => console.warn(JSON.stringify({ eventKey: event.eventKey, eventType: event.eventType, payload: event.payload })),
    'editorial.expired': async event => console.info(JSON.stringify({ eventKey: event.eventKey, eventType: event.eventType, payload: event.payload })),
    'task.failed': async event => {
      const payload = event.payload as { runId?: string }
      if (payload.runId) await pool.query(`WITH failed AS (
        SELECT payload->>'planItemId' AS item_id,payload->>'jobId' AS job_id FROM editorial.task_runs
        WHERE id=$1 AND task_name='creative.render' AND status='failed'
      ), items AS (
        UPDATE editorial.editorial_plan_items i SET status='failed',updated_at=now()
        FROM failed f WHERE i.id::text=f.item_id AND i.status='generating' RETURNING i.plan_id
      ), jobs AS (
        UPDATE editorial.generation_jobs j SET status='failed',error='render_failed',completed_at=now()
        FROM failed f WHERE j.id::text=f.job_id AND j.status IN ('pending','active') RETURNING j.plan_id
      ) UPDATE editorial.editorial_plans p SET status='needs_review',updated_at=now()
        FROM jobs j WHERE p.id=j.plan_id`, [payload.runId])
      console.error(JSON.stringify({ eventKey: event.eventKey, eventType: event.eventType, payload: event.payload }))
    },
  },
  onError: error => console.error('editorial executor error', error),
})

let stopping = false
async function stop() {
  if (stopping) return
  stopping = true
  try { await supervisor.stop() }
  finally { await pool.end() }
}

process.on('SIGTERM', () => { void stop() })
process.on('SIGINT', () => { void stop() })

async function start() {
  if (process.env.EDITORIAL_EXECUTOR_ENABLED !== 'true') {
    console.info('Editorial executor remains disabled; set EDITORIAL_EXECUTOR_ENABLED=true after the production cutover gate.')
    await pool.end()
    return
  }
  const expectedMigration = process.env.EXPECTED_DB_MIGRATION ?? '0061_editorial_workflow_safety'
  const migration = await pool.query<{ applied: boolean }>(
    `SELECT EXISTS(SELECT 1 FROM public.schema_migrations WHERE version=$1) AS applied`,
    [expectedMigration],
  )
  if (migration.rows[0]?.applied !== true) throw new Error(`Required database migration ${expectedMigration} is not applied`)
  await supervisor.start()
  console.info(JSON.stringify({ event: 'editorial_executor.started', owner, enabledTaskHandlers: ['news-radar.daily', 'editorial-batch.15day', 'editorial.expiry.sweep', 'slot.compose', 'publication.due', 'publication.reconcile', 'inbox.message', 'inbox.retention.cleanup'] }))
}

void start().catch(async error => {
  console.error('editorial executor failed to start', error)
  process.exitCode = 1
  await pool.end().catch(() => undefined)
})
