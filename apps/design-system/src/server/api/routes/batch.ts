import { Hono } from 'hono'
import { db, pool } from '../db'
import { generationJobs } from '@/db/editorial-schema'
import { eq, sql } from 'drizzle-orm'
import { getAuthenticatedUserId } from '../auth'
import { notFound } from './helpers'
import { applyDesignEditorialCommand } from '@/server/editorial/apply-command'

export async function enqueueEditorialBatchForPlan(planId: string, actor: string) {
  const result = (await pool.query<{ result: { error?: string; jobId?: string; taskKey?: string; replay?: boolean } }>(
    'SELECT editorial.plan_batch_command($1,$2,$3) AS result', [planId,'start',actor],
  )).rows[0]!.result
  if (result.error) return { error: result.error === 'plan_not_found' ? 'not_found' : 'plan_not_approved' } as const
  const [job] = await db.select().from(generationJobs).where(eq(generationJobs.id,result.jobId!))
  return { status: result.replay ? 200 as const : 202 as const, job, resumed: Boolean(result.replay), idempotencyKey: result.taskKey }
}

export const batchRoutes = new Hono()
batchRoutes.get('/', async c => {
  const page = Math.max(1, Number(c.req.query('page')) || 1)
  const jobs = await db.select().from(generationJobs).orderBy(sql`${generationJobs.createdAt} DESC`).limit(30).offset((page-1)*30)
  return c.json({ jobs, page })
})
batchRoutes.post('/start', async c => {
  const { planId } = await c.req.json().catch(() => ({})) as { planId?: string }
  if (!planId || !/^[0-9a-f-]{36}$/iu.test(planId)) return c.json({ error: 'plan_id_required' },400)
  const result = await enqueueEditorialBatchForPlan(planId,getAuthenticatedUserId(c))
  if ('error' in result) return c.json({ error: result.error },409)
  return c.json({ ...result.job, batchId: result.job?.id, idempotencyKey: result.idempotencyKey, resumed: result.resumed },result.status)
})
batchRoutes.get('/:id/status', async c => {
  const [job] = await db.select().from(generationJobs).where(eq(generationJobs.id,c.req.param('id')))
  if (!job) notFound('Lote')
  const progress = (await pool.query(`SELECT i.status,count(*)::int AS count FROM editorial.editorial_plan_items i
    WHERE i.plan_id=$1 GROUP BY i.status`, [job!.planId])).rows
  const task = (await pool.query(`SELECT id,status,attempt,error,checkpoint FROM editorial.task_runs WHERE idempotency_key=$1`,
    [`editorial-batch.15day:job:${job!.id}`])).rows[0] ?? null
  return c.json({ job, progress, taskRun: task })
})
for (const action of ['pause','resume','cancel','retry'] as const) {
  batchRoutes.post(`/:id/${action}`, async c => {
    const [job] = await db.select().from(generationJobs).where(eq(generationJobs.id,c.req.param('id')))
    if (!job?.planId) notFound('Lote')
    const result = (await pool.query<{ result: { error?: string } }>('SELECT editorial.plan_batch_command($1,$2,$3) AS result',
      [job!.planId,action,getAuthenticatedUserId(c)])).rows[0]!.result
    return c.json(result,result.error ? 409 : 200)
  })
}
batchRoutes.post('/:id/retry-failed', async c => {
  const [job] = await db.select().from(generationJobs).where(eq(generationJobs.id,c.req.param('id')))
  if (!job?.planId) notFound('Lote')
  const result = (await pool.query<{ result: { error?: string } }>('SELECT editorial.plan_batch_command($1,$2,$3) AS result',
    [job!.planId,'retry',getAuthenticatedUserId(c)])).rows[0]!.result
  return c.json(result,result.error ? 409 : 200)
})
batchRoutes.post('/:id/approve-all', async c => {
  const [job] = await db.select().from(generationJobs).where(eq(generationJobs.id,c.req.param('id')))
  if (!job?.planId) notFound('Lote')
  const candidates = (await pool.query<{ id: string; revision: number }>(`SELECT c.id,c.revision FROM editorial.unified_creatives c
    JOIN editorial.editorial_plan_items i ON i.id=c.plan_item_id WHERE i.plan_id=$1 AND c.editorial_state='awaiting_review'`, [job!.planId])).rows
  const blocked = []
  let approved = 0
  for (const item of candidates) {
    const result = await applyDesignEditorialCommand(pool,{ creativeId: item.id, expectedRevision: item.revision,
      command: 'approve', actorId: getAuthenticatedUserId(c) })
    if (result.ok) approved++
    else blocked.push({ id: item.id, reason: result.code })
  }
  return c.json({ approved, blockedCount: blocked.length, blocked })
})
