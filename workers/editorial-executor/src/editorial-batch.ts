import type { Pool } from 'pg'
import type { TaskHandler } from '@plataforma/task-runtime'
import { preparePlanItem, updatePlanBatchProgress } from './plan-item-workflow.js'
import { pilotLimits } from './pilot-limits.js'

interface PlanRow {
  id: string
  title: string
  status: string
  campaign_id: string
}

interface PlanItemRow {
  id: string
  plan_id: string
  position: number
  scheduled_date: string | null
  format: string
  thesis_id: string
  thesis_title: string | null
  hook_strategy: string | null
  depth_level: string | null
  audience_stage: string | null
  cta: string | null
  visual_direction: string | null
  template_suggestion: string | null
  status: string
}

interface BatchCheckpoint {
  planId: string
  processedItemIds: string[]
  failedItems: Array<{ planItemId: string; error: string }>
  lastPosition: number
}

function parseCheckpoint(raw: Record<string, unknown> | null, planId: string): BatchCheckpoint {
  const processed = Array.isArray(raw?.processedItemIds)
    ? raw.processedItemIds.filter((value): value is string => typeof value === 'string')
    : []
  const failed = Array.isArray(raw?.failedItems)
    ? raw.failedItems.filter(
        (entry): entry is { planItemId: string; error: string } =>
          typeof entry === 'object' &&
          entry !== null &&
          typeof (entry as { planItemId?: unknown }).planItemId === 'string' &&
          typeof (entry as { error?: unknown }).error === 'string',
      )
    : []
  const lastPosition = typeof raw?.lastPosition === 'number' && Number.isFinite(raw.lastPosition)
    ? raw.lastPosition
    : 0
  return {
    planId: typeof raw?.planId === 'string' ? raw.planId : planId,
    processedItemIds: processed,
    failedItems: failed,
    lastPosition,
  }
}

export interface EditorialBatchDeps {
  /** Optional custom item processor for testing or future LLM/render pipelines. */
  processPlanItem?: (input: { pool: Pool; plan: PlanRow; item: PlanItemRow; jobId: string | null }) => Promise<string>
}

async function defaultProcessPlanItem(input: { pool: Pool; plan: PlanRow; item: PlanItemRow; jobId: string | null }): Promise<string> {
  return preparePlanItem(input.pool, input.item.id, input.jobId)
}

export function createEditorialBatchTaskHandler(pool: Pool, deps: EditorialBatchDeps = {}): TaskHandler {
  const processPlanItem = deps.processPlanItem ?? defaultProcessPlanItem

  return async (request, context) => {
    const payload = request.payload as { planId?: string; generationJobId?: string | null }
    let planId = payload.planId ?? request.itemId ?? null

    if (!planId) {
      const nextPlan = await pool.query<{ id: string }>(
        `SELECT id FROM editorial.editorial_plans WHERE status = 'approved' ORDER BY approved_at ASC NULLS LAST, created_at ASC LIMIT 1`,
      )
      planId = nextPlan.rows[0]?.id ?? null
    }

    if (!planId) {
      return {
        result: { ok: true, skipped: true, reason: 'no_approved_plan' },
        events: [],
      }
    }

    const planRes = await pool.query<PlanRow>(
      `SELECT id, title, status, campaign_id FROM editorial.editorial_plans WHERE id = $1::uuid`,
      [planId],
    )
    const plan = planRes.rows[0]
    if (!plan) {
      throw new Error(`Editorial plan ${planId} was not found`)
    }

    const jobId = payload.generationJobId ?? null
    if (!jobId) return { result: { skipped: true, reason: 'generation_job_required' } }
    const itemCount = await pool.query<{ count: number }>(
      'SELECT count(*)::int AS count FROM editorial.editorial_plan_items WHERE plan_id=$1', [planId])
    if ((itemCount.rows[0]?.count ?? 0) > pilotLimits().batchItems) {
      throw new Error('editorial_pilot_batch_limit_exceeded')
    }
    if (jobId) {
      const jobStateRes = await pool.query<{ status: string }>(
        `SELECT status FROM editorial.generation_jobs WHERE id = $1::uuid`,
        [jobId],
      )
      const currentStatus = jobStateRes.rows[0]?.status
      if (!currentStatus || ['paused','cancelled','completed'].includes(currentStatus)) {
        return {
          result: { ok: true, planId, generationJobId: jobId, status: currentStatus, stoppedEarly: true },
          events: [{
            eventKey: `${request.idempotencyKey}:editorial-batch.${currentStatus}`,
            eventType: `editorial-batch.${currentStatus}`,
            payload: { runId: context.runId, planId, generationJobId: jobId },
          }],
        }
      }
      await pool.query(
        `UPDATE editorial.generation_jobs SET status = 'active', started_at = COALESCE(started_at, now()), attempts = attempts + 1 WHERE id = $1::uuid AND status IN ('pending','active','failed')`,
        [jobId],
      )
    }

    await pool.query(
      `UPDATE editorial.editorial_plans SET status = 'generating', updated_at = now() WHERE id = $1::uuid`,
      [planId],
    )

    const itemsRes = await pool.query<PlanItemRow>(
      `SELECT pi.id, pi.plan_id, pi.position, pi.scheduled_date::text, pi.format,
              pi.thesis_id, t.title AS thesis_title, pi.hook_strategy, pi.depth_level,
              pi.audience_stage, pi.cta, pi.visual_direction, pi.template_suggestion, pi.status
       FROM editorial.editorial_plan_items pi
       LEFT JOIN editorial.theses t ON t.id = pi.thesis_id
       WHERE pi.plan_id = $1::uuid
       ORDER BY pi.position ASC, pi.created_at ASC`,
      [planId],
    )

    const checkpoint = parseCheckpoint(context.checkpoint?.planId === planId ? context.checkpoint : null, planId)
    const processedSet = new Set(checkpoint.processedItemIds)
    const failedById = new Map(checkpoint.failedItems.map((entry) => [entry.planItemId, entry.error]))
    const createdContentItemIds: string[] = []
    let pausedOrCancelled: 'paused' | 'cancelled' | null = null

    for (const item of itemsRes.rows) {
      if (context.signal.aborted) {
        throw new Error('Editorial batch aborted during shutdown')
      }
      if (processedSet.has(item.id)) {
        continue
      }

      if (jobId) {
        const checkJob = await pool.query<{ status: string }>(
          `SELECT status FROM editorial.generation_jobs WHERE id = $1::uuid`,
          [jobId],
        )
        const state = checkJob.rows[0]?.status
        if (state === 'paused' || state === 'cancelled') {
          pausedOrCancelled = state
          break
        }
      }

      try {
        const contentItemId = await processPlanItem({ pool, plan, item, jobId })
        createdContentItemIds.push(contentItemId)
        processedSet.add(item.id)
        failedById.delete(item.id)
        checkpoint.processedItemIds = [...processedSet]
        checkpoint.failedItems = [...failedById.entries()].map(([planItemId, error]) => ({ planItemId, error }))
        checkpoint.lastPosition = item.position
        await context.saveCheckpoint(checkpoint as unknown as Record<string, unknown>)
      } catch (error) {
        const message = error instanceof Error ? error.message.slice(0, 400) : 'item_processing_failed'
        failedById.set(item.id, message)
        await pool.query(`UPDATE editorial.editorial_plan_items SET status='failed',updated_at=now() WHERE id=$1`, [item.id])
        checkpoint.failedItems = [...failedById.entries()].map(([planItemId, err]) => ({ planItemId, error: err }))
        checkpoint.lastPosition = item.position
        await context.saveCheckpoint(checkpoint as unknown as Record<string, unknown>)
      }
    }

    const totalItems = itemsRes.rows.length
    const processedCount = processedSet.size
    const failedItems = [...failedById.entries()].map(([planItemId, error]) => ({ planItemId, error }))
    const finalStatus = pausedOrCancelled ?? (failedItems.length > 0 ? 'failed' : 'active')

    if (jobId) {
      await pool.query(
        `UPDATE editorial.generation_jobs
         SET status = $2,
             output_data = $3::jsonb,
             error = $4,
             completed_at = CASE WHEN $2 IN ('completed', 'failed', 'cancelled') THEN now() ELSE completed_at END
         WHERE id = $1::uuid AND status='active'`,
        [
          jobId,
          finalStatus,
          JSON.stringify({ totalItems, processedCount, failedCount: failedItems.length, failedItems }),
          failedItems.length > 0 ? `${failedItems.length} item(s) falharam no lote` : null,
        ],
      )
    }

    if (!pausedOrCancelled) {
      const nextPlanStatus = failedItems.length > 0 ? 'needs_review' : 'generating'
      await pool.query(
        `UPDATE editorial.editorial_plans SET status = $2, updated_at = now() WHERE id = $1::uuid`,
        [planId, nextPlanStatus],
      )
    }
    if (!pausedOrCancelled && !failedItems.length && itemsRes.rows[0]) await updatePlanBatchProgress(pool, itemsRes.rows[0].id, jobId)

    return {
      result: {
        ok: finalStatus !== 'failed',
        planId,
        generationJobId: jobId,
        status: finalStatus,
        totalItems,
        processedCount,
        createdCount: createdContentItemIds.length,
        failedCount: failedItems.length,
        failedItems,
      },
      events: [{
        eventKey: `${request.idempotencyKey}:editorial-batch.${finalStatus}`,
        eventType: finalStatus === 'active' ? 'editorial-batch.queued' : `editorial-batch.${finalStatus}`,
        payload: {
          runId: context.runId,
          planId,
          generationJobId: jobId,
          totalItems,
          processedCount,
          failedCount: failedItems.length,
        },
      }],
    }
  }
}
