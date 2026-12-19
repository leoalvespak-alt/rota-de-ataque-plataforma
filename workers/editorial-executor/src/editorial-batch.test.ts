import { describe, expect, it, vi } from 'vitest'
import { makeTaskRequest, type TaskExecutionContext } from '@plataforma/task-runtime'
import { createEditorialBatchTaskHandler } from './editorial-batch.js'

function makeContext(checkpoint: Record<string, unknown> | null = null): TaskExecutionContext & { saved: Record<string, unknown>[] } {
  const saved: Record<string, unknown>[] = []
  return {
    runId: 'run-batch-1',
    attempt: 1,
    checkpoint,
    signal: new AbortController().signal,
    saved,
    saveCheckpoint: async (value) => { saved.push(value) },
  }
}

const plan = { id: '11111111-1111-4111-8111-111111111111', title: 'Lote Quinzenal', status: 'generating', campaign_id: '22222222-2222-4222-8222-222222222222' }
const item1 = {
  id: '33333333-3333-4333-8333-333333333331',
  plan_id: plan.id,
  position: 1,
  scheduled_date: '2026-12-20',
  format: 'carrossel',
  thesis_id: '44444444-4444-4444-8444-444444444444',
  thesis_title: 'Direção vence esforço',
  hook_strategy: 'Hook 1',
  depth_level: 'profundo',
  audience_stage: 'consciencia',
  cta: 'Salve para revisar',
  visual_direction: 'limpo',
  template_suggestion: 'CrCover',
  status: 'planned',
}
const item2 = { ...item1, id: '33333333-3333-4333-8333-333333333332', position: 2, hook_strategy: 'Hook 2' }

describe('editorial-batch.15day task handler', () => {
  it('processes all plan items, persists checkpoints, and emits completion event', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [plan] }) // select plan
      .mockResolvedValueOnce({ rows: [{ status: 'pending' }] }) // select job status
      .mockResolvedValueOnce({ rows: [] }) // update job active
      .mockResolvedValueOnce({ rows: [] }) // update plan generating
      .mockResolvedValueOnce({ rows: [item1, item2] }) // select plan items
      .mockResolvedValueOnce({ rows: [{ status: 'active' }] }) // check job before item1
      .mockResolvedValueOnce({ rows: [{ status: 'active' }] }) // check job before item2
      .mockResolvedValueOnce({ rows: [] }) // update job completed
      .mockResolvedValueOnce({ rows: [] }) // update plan ready_for_review

    const processPlanItem = vi.fn()
      .mockResolvedValueOnce('content-1')
      .mockResolvedValueOnce('content-2')

    const ctx = makeContext()
    const handler = createEditorialBatchTaskHandler({ query } as never, { processPlanItem })
    const req = makeTaskRequest('editorial-batch.15day', { planId: plan.id, generationJobId: 'job-1' }, { occurrenceKey: `plan:${plan.id}` })
    const outcome = await handler(req, ctx)

    expect(processPlanItem).toHaveBeenCalledTimes(2)
    expect(ctx.saved).toHaveLength(2)
    expect(outcome.result).toMatchObject({ ok: true, status: 'completed', totalItems: 2, processedCount: 2, failedCount: 0 })
    expect(outcome.events?.[0]).toMatchObject({ eventType: 'editorial-batch.completed' })
  })

  it('resumes from checkpoint without reprocessing completed items and records partial failure', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [plan] })
      .mockResolvedValueOnce({ rows: [] }) // update plan generating
      .mockResolvedValueOnce({ rows: [item1, item2] })
      .mockResolvedValueOnce({ rows: [] }) // update plan needs_review

    const processPlanItem = vi.fn().mockRejectedValueOnce(new Error('boom item 2'))
    const ctx = makeContext({ planId: plan.id, processedItemIds: [item1.id], failedItems: [], lastPosition: 1 })
    const handler = createEditorialBatchTaskHandler({ query } as never, { processPlanItem })
    const req = makeTaskRequest('editorial-batch.15day', { planId: plan.id }, { occurrenceKey: `plan:${plan.id}` })
    const outcome = await handler(req, ctx)

    expect(processPlanItem).toHaveBeenCalledTimes(1)
    expect(processPlanItem).toHaveBeenCalledWith(expect.objectContaining({ item: item2 }))
    expect(outcome.result).toMatchObject({ ok: true, processedCount: 1, failedCount: 1 })
  })

  it('stops cleanly when no approved plan exists', async () => {
    const query = vi.fn().mockResolvedValueOnce({ rows: [] })
    const ctx = makeContext()
    const handler = createEditorialBatchTaskHandler({ query } as never)
    const req = makeTaskRequest('editorial-batch.15day', {}, { scheduleTime: new Date().toISOString() })
    const outcome = await handler(req, ctx)
    expect(outcome.result).toMatchObject({ ok: true, skipped: true, reason: 'no_approved_plan' })
  })
})
