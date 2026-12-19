import { and, count, eq, inArray, sql } from 'drizzle-orm'
import { Hono } from 'hono'
import { contentItems, editorialPlanItems, editorialPlans, generationJobs } from '@/db/editorial-schema'
import { editorialTable } from '@/db/schema-names'
import { db } from '../db'
import { getAuthenticatedUserId } from '../auth'
import { notFound } from './helpers'

export async function enqueueEditorialBatchForPlan(planId: string, actor: string) {
  const [plan] = await db.select().from(editorialPlans).where(eq(editorialPlans.id, planId))
  if (!plan) return { error: 'not_found' as const }
  if (plan.status !== 'approved') return { error: 'plan_not_approved' as const }

  const [existing] = await db.select().from(generationJobs).where(
    and(eq(generationJobs.planId, planId), inArray(generationJobs.status, ['pending', 'active', 'paused'])),
  )
  if (existing) {
    return { status: 200 as const, job: existing, resumed: true }
  }

  const [job] = await db.insert(generationJobs).values({
    planId,
    campaignId: plan.campaignId,
    type: 'plan_campaign',
    status: 'pending',
    inputData: { planId, execution: 'editorial-executor', requestedBy: actor },
  }).returning()

  // Enqueue durable task matching the real editorial.task_runs schema (0049+).
  const idempotencyKey = `editorial-batch.15day:plan:${planId}`
  await db.execute(sql`
    INSERT INTO ${sql.raw(editorialTable('task_runs'))} (
      task_name, idempotency_key, payload, status, attempt,
      schedule_time, available_at, priority, lane, max_attempts, item_id, updated_at
    )
    VALUES (
      'editorial-batch.15day',
      ${idempotencyKey},
      ${JSON.stringify({ planId, generationJobId: job?.id ?? null, campaignId: plan.campaignId, requestedBy: actor })}::jsonb,
      'accepted',
      0,
      now(),
      now(),
      20,
      'heavy',
      4,
      ${planId}::uuid,
      now()
    )
    ON CONFLICT (idempotency_key) DO NOTHING
  `)

  await db.update(editorialPlans).set({ status: 'generating', updatedAt: new Date() }).where(eq(editorialPlans.id, planId))
  return { status: 202 as const, job, resumed: false, idempotencyKey }
}

export const batchRoutes = new Hono()
batchRoutes.get('/', async (c) => {
  const jobs = await db.select().from(generationJobs).orderBy(sql`${generationJobs.createdAt} DESC`).limit(50)
  return c.json({ jobs })
})
batchRoutes.post('/start', async (c) => {
  const { planId } = await c.req.json().catch(() => ({})) as { planId?: string }
  if (!planId) return c.json({ error: 'planId é obrigatório.' }, 400)
  const actor = getAuthenticatedUserId(c)
  const result = await enqueueEditorialBatchForPlan(planId, actor)
  if ('error' in result) {
    if (result.error === 'not_found') notFound('Plano')
    return c.json({ error: 'Aprove o plano antes de iniciar o lote.' }, 409)
  }
  return c.json({ ...result.job, batchId: result.job?.id, idempotencyKey: result.idempotencyKey ?? null, resumed: result.resumed }, result.status)
})
batchRoutes.get('/:id/status', async (c) => {
  const [job] = await db.select().from(generationJobs).where(eq(generationJobs.id, c.req.param('id')))
  if (!job) notFound('Lote')
  const [statuses] = await db.select({
    total: count(),
    pending: sql<number>`count(*) filter (where ${contentItems.status} = 'draft')::int`,
    generating: sql<number>`count(*) filter (where ${contentItems.status} = 'generating')::int`,
    readyForApproval: sql<number>`count(*) filter (where ${contentItems.status} = 'ready_for_approval')::int`,
    needsRevision: sql<number>`count(*) filter (where ${contentItems.status} = 'needs_revision')::int`,
    approved: sql<number>`count(*) filter (where ${contentItems.status} = 'approved')::int`,
  }).from(contentItems).innerJoin(editorialPlanItems, eq(contentItems.planItemId, editorialPlanItems.id)).where(eq(editorialPlanItems.planId, job.planId!))

  const taskRunRes = job.planId
    ? await db.execute(sql`
        SELECT id, status, attempt, max_attempts, error, checkpoint, started_at, completed_at
        FROM ${sql.raw(editorialTable('task_runs'))}
        WHERE idempotency_key = ${`editorial-batch.15day:plan:${job.planId}`}
        LIMIT 1
      `)
    : { rows: [] }

  return c.json({ job, progress: statuses, taskRun: taskRunRes.rows[0] ?? null })
})
for (const [path, status] of [['pause', 'paused'], ['resume', 'active'], ['cancel', 'cancelled']] as const) {
  batchRoutes.post(`/:id/${path}`, async (c) => {
    const [updated] = await db.update(generationJobs).set({ status }).where(eq(generationJobs.id, c.req.param('id'))).returning()
    if (!updated) notFound('Lote')
    if (path === 'resume' && updated.planId) {
      await db.execute(sql`
        UPDATE ${sql.raw(editorialTable('task_runs'))}
        SET status = 'accepted', available_at = now(), updated_at = now()
        WHERE idempotency_key = ${`editorial-batch.15day:plan:${updated.planId}`}
          AND status IN ('failed', 'retry_scheduled')
      `)
    }
    return c.json(updated)
  })
}
batchRoutes.post('/:id/retry-failed', async (c) => {
  const [job] = await db.select().from(generationJobs).where(eq(generationJobs.id, c.req.param('id')))
  if (!job) notFound('Lote')
  const failed = await db.select({ id: contentItems.id }).from(contentItems).innerJoin(editorialPlanItems, eq(contentItems.planItemId, editorialPlanItems.id)).where(and(eq(editorialPlanItems.planId, job.planId!), eq(contentItems.status, 'needs_revision')))
  if (failed.length) await db.update(contentItems).set({ status: 'generating', updatedAt: new Date() }).where(inArray(contentItems.id, failed.map((item) => item.id)))
  if (job.planId) {
    await db.execute(sql`
      UPDATE ${sql.raw(editorialTable('task_runs'))}
      SET status = 'accepted', available_at = now(), max_attempts = GREATEST(max_attempts, attempt + 1), updated_at = now()
      WHERE idempotency_key = ${`editorial-batch.15day:plan:${job.planId}`}
        AND status IN ('failed', 'completed')
    `)
  }
  return c.json({ retried: failed.length })
})
batchRoutes.post('/:id/approve-all', async (c) => {
  const [job] = await db.select().from(generationJobs).where(eq(generationJobs.id, c.req.param('id')))
  if (!job) notFound('Lote')
  const candidates = await db.select({ id: contentItems.id, status: contentItems.status, renderId: contentItems.renderId })
    .from(contentItems)
    .innerJoin(editorialPlanItems, eq(contentItems.planItemId, editorialPlanItems.id))
    .where(eq(editorialPlanItems.planId, job.planId!))

  const approvableIds = candidates.filter((item) => item.status === 'ready_for_approval' && item.renderId !== null).map((item) => item.id)
  const blocked = candidates
    .filter((item) => !(item.status === 'ready_for_approval' && item.renderId !== null))
    .map((item) => ({
      id: item.id,
      reason: item.status !== 'ready_for_approval' ? `status_${item.status}` : 'missing_render_manifest',
    }))

  if (approvableIds.length > 0) {
    await db.update(contentItems).set({ status: 'approved', updatedAt: new Date() }).where(inArray(contentItems.id, approvableIds))
  }
  return c.json({ approved: approvableIds.length, blockedCount: blocked.length, blocked })
})
