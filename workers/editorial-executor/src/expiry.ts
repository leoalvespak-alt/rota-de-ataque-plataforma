import type { Pool } from 'pg'
import type { TaskHandler } from '@plataforma/task-runtime'

export interface ExpirySweepResult {
  expired: number
  creativeIds: string[]
}

/**
 * Move para `expired` os criativos agendados cujo horário já passou do período de
 * carência, gravando motivo e trilha. Idempotente: rodar duas vezes não altera o
 * que já foi expirado.
 */
export async function expireOverdueCreatives(pool: Pool, options: { graceMinutes?: number; limit?: number; now?: Date } = {}): Promise<ExpirySweepResult> {
  const graceMinutes = options.graceMinutes ?? Number(process.env.PUBLICATION_SCHEDULE_GRACE_MINUTES ?? 15)
  const limit = options.limit ?? 200
  const grace = Number.isFinite(graceMinutes) && graceMinutes >= 0 ? graceMinutes : 15

  const result = await pool.query<{ creative_id: string }>(
    `WITH overdue AS (
       SELECT id, editorial_state, status
       FROM editorial.unified_creatives
       WHERE status IN ('scheduled', 'ready', 'approved')
         AND scheduled_for IS NOT NULL
         AND scheduled_for < now() - ($1::int * interval '1 minute')
         AND COALESCE(editorial_state, 'scheduled') IN ('scheduled', 'ready_for_queue')
       ORDER BY scheduled_for ASC
       LIMIT $2
       FOR UPDATE SKIP LOCKED
     ), updated AS (
       UPDATE editorial.unified_creatives creative
       SET editorial_state = 'expired',
           status = 'expired',
           state_reason = 'expired_schedule',
           blocked_reason = 'expired_schedule',
           updated_at = now()
       FROM overdue
       WHERE creative.id = overdue.id
       RETURNING creative.id, overdue.editorial_state AS from_state, creative.revision
     ), trail AS (
       INSERT INTO editorial.editorial_state_transitions(
         creative_id, from_state, to_state, command, actor_id, revision, reason
       )
       SELECT id, from_state, 'expired', 'expire', 'editorial.expiry.sweep', revision, 'expired_schedule'
       FROM updated
       RETURNING creative_id
     )
     SELECT creative_id FROM trail`,
    [grace, limit],
  )

  const creativeIds = (result.rows ?? []).map((row) => row.creative_id)
  if (creativeIds.length > 0) {
    await pool.query(
      `INSERT INTO audit_log(actor_id, action, target, after)
       VALUES($1, 'editorial.expiry.sweep', $2, $3::jsonb)`,
      ['editorial.expiry.sweep', 'unified_creatives', JSON.stringify({ expired: creativeIds.length, creativeIds })],
    )
  }
  return { expired: creativeIds.length, creativeIds }
}

export function createExpirySweepTaskHandler(pool: Pool): TaskHandler {
  return async (_request, context) => {
    const result = await expireOverdueCreatives(pool)
    void context
    return {
      result: { ok: true, expired: result.expired },
      events: result.expired > 0
        ? [{
            eventKey: `expiry:${context.runId}`,
            eventType: 'editorial.expired',
            payload: { runId: context.runId, expired: result.expired, creativeIds: result.creativeIds },
          }]
        : [],
    }
  }
}
