import type { Pool } from 'pg'
import type { TaskHandler } from '@plataforma/task-runtime'
import { COPY_MATRIX_VERSION, ROTA_SKILL_SNAPSHOT_HASH } from '@plataforma/shared'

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
  processPlanItem?: (input: { pool: Pool; plan: PlanRow; item: PlanItemRow }) => Promise<string>
}

async function defaultProcessPlanItem(input: { pool: Pool; plan: PlanRow; item: PlanItemRow }): Promise<string> {
  const { pool, plan, item } = input
  const existing = await pool.query<{ id: string }>(
    `SELECT id FROM editorial.content_items WHERE plan_item_id = $1::uuid ORDER BY created_at LIMIT 1`,
    [item.id],
  )
  if (existing.rows[0]?.id) {
    await pool.query(
      `UPDATE editorial.editorial_plan_items SET status = 'draft_ready', updated_at = now() WHERE id = $1::uuid`,
      [item.id],
    )
    return existing.rows[0].id
  }

  const hook = item.hook_strategy?.trim() || `${item.thesis_title ?? plan.title} (${item.format})`
  const copyData = {
    source: 'editorial-batch.15day',
    planId: plan.id,
    planItemId: item.id,
    doctrineVersion: COPY_MATRIX_VERSION,
    skillSnapshotHash: ROTA_SKILL_SNAPSHOT_HASH,
    position: item.position,
    scheduledDate: item.scheduled_date,
    format: item.format,
    hookStrategy: item.hook_strategy,
    depthLevel: item.depth_level,
    audienceStage: item.audience_stage,
    cta: item.cta,
    visualDirection: item.visual_direction,
    templateSuggestion: item.template_suggestion,
    requiresHumanReview: true,
    requiresRenderManifest: true,
  }

  const inserted = await pool.query<{ id: string }>(
    `INSERT INTO editorial.content_items (
       thesis_id, plan_item_id, objective, angle, hook, cta,
       brand_voice_version, status, origin, format, copy_data,
       template_id, version, content_version, created_by, updated_at
     )
     VALUES (
       $1::uuid, $2::uuid, $3, $4, $5, $6::jsonb,
       $7, 'ready_for_approval', 'automation', $8, $9::jsonb,
       $10, 1, 1, 'editorial-batch.15day', now()
     )
     RETURNING id`,
    [
      item.thesis_id,
      item.id,
      plan.title,
      item.visual_direction ?? item.depth_level ?? item.format,
      hook,
      JSON.stringify(item.cta ? { text: item.cta } : {}),
      COPY_MATRIX_VERSION,
      item.format,
      JSON.stringify(copyData),
      item.template_suggestion ?? null,
    ],
  )
  const contentItemId = inserted.rows[0]?.id
  if (!contentItemId) {
    throw new Error(`Failed to persist content_item for plan_item ${item.id}`)
  }

  await pool.query(
    `UPDATE editorial.editorial_plan_items SET status = 'draft_ready', updated_at = now() WHERE id = $1::uuid`,
    [item.id],
  )
  return contentItemId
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
    if (jobId) {
      const jobStateRes = await pool.query<{ status: string }>(
        `SELECT status FROM editorial.generation_jobs WHERE id = $1::uuid`,
        [jobId],
      )
      const currentStatus = jobStateRes.rows[0]?.status
      if (currentStatus === 'paused' || currentStatus === 'cancelled') {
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
        `UPDATE editorial.generation_jobs SET status = 'active', started_at = COALESCE(started_at, now()), attempts = attempts + 1 WHERE id = $1::uuid`,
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

    const checkpoint = parseCheckpoint(context.checkpoint, planId)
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
        const contentItemId = await processPlanItem({ pool, plan, item })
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
        checkpoint.failedItems = [...failedById.entries()].map(([planItemId, err]) => ({ planItemId, error: err }))
        checkpoint.lastPosition = item.position
        await context.saveCheckpoint(checkpoint as unknown as Record<string, unknown>)
      }
    }

    const totalItems = itemsRes.rows.length
    const processedCount = processedSet.size
    const failedItems = [...failedById.entries()].map(([planItemId, error]) => ({ planItemId, error }))
    const finalStatus = pausedOrCancelled ?? (failedItems.length > 0 && processedCount === 0 ? 'failed' : 'completed')

    if (jobId) {
      await pool.query(
        `UPDATE editorial.generation_jobs
         SET status = $2,
             output_data = $3::jsonb,
             error = $4,
             completed_at = CASE WHEN $2 IN ('completed', 'failed', 'cancelled') THEN now() ELSE completed_at END
         WHERE id = $1::uuid`,
        [
          jobId,
          finalStatus,
          JSON.stringify({ totalItems, processedCount, failedCount: failedItems.length, failedItems }),
          failedItems.length > 0 ? `${failedItems.length} item(s) falharam no lote` : null,
        ],
      )
    }

    if (!pausedOrCancelled) {
      const nextPlanStatus = failedItems.length > 0 ? 'needs_review' : 'ready_for_review'
      await pool.query(
        `UPDATE editorial.editorial_plans SET status = $2, updated_at = now() WHERE id = $1::uuid`,
        [planId, nextPlanStatus],
      )
    }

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
        eventType: `editorial-batch.${finalStatus}`,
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
