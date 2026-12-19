import { createDatabase, editorialTable } from '@plataforma/db'
import {
  fromLegacyStatus,
  validateEditorialTransition,
  type EditorialCommand,
  type EditorialState,
} from '@plataforma/shared'

export interface EditorialCommandBody {
  command: EditorialCommand
  expectedRevision?: number
  title?: string
  caption?: string
  channel?: string
  format?: string
  accountId?: string | null
  scheduledFor?: string | null
  timezone?: string
  reason?: string
  confirmation?: {
    externalId?: string
    permalink?: string
    evidenceNote?: string
  }
}

export interface EditorialCommandSuccess {
  ok: true
  item: Record<string, unknown>
  editorialState: EditorialState
  revision: number
  scheduledTaskKey: string | null
}

export interface EditorialCommandFailure {
  ok: false
  status: 400 | 404 | 409
  code: string
  message: string
  currentState?: string
  currentRevision?: number
}

export type EditorialCommandResult = EditorialCommandSuccess | EditorialCommandFailure

interface CreativeRow {
  id: string
  title: string | null
  caption: string | null
  channel: string | null
  format: string | null
  status: string
  editorial_state: string | null
  revision: number
  approved_by: string | null
  approved_revision: number | null
  account_id: string | null
  scheduled_for: string | null
  timezone: string | null
  media_asset_ref: string | null
  media_manifest: unknown[] | null
  blocked_reason: string | null
}

/**
 * Comando editorial canônico do Prospector: uma única transação grava estado,
 * revisão, aprovação, bloqueio, trilha, auditoria e a tarefa `publication.due`.
 * Nenhuma rota pode alterar estado editorial fora deste caminho.
 */
type AppPool = ReturnType<typeof createDatabase>['pool']

export async function applyEditorialCommand(
  pool: AppPool,
  input: { creativeId: string; actorId: string; body: EditorialCommandBody; now?: Date },
): Promise<EditorialCommandResult> {
  const client = await pool.connect()
  const { creativeId, actorId, body } = input
  try {
    await client.query('BEGIN')
    const creativesTable = editorialTable('unified_creatives')
    const transitionsTable = editorialTable('editorial_state_transitions')
    const runsTable = editorialTable('task_runs')

    const current = (await client.query<CreativeRow>(
      `SELECT id, title, caption, channel, format, status, editorial_state, revision,
              approved_by, approved_revision, account_id, scheduled_for::text, timezone,
              media_asset_ref, media_manifest, blocked_reason
       FROM ${creativesTable} WHERE id=$1 FOR UPDATE`,
      [creativeId],
    )).rows[0]

    if (!current) {
      await client.query('ROLLBACK')
      return { ok: false, status: 404, code: 'not_found', message: 'Criativo não encontrado.' }
    }

    const currentState = (current.editorial_state as EditorialState | null) ?? fromLegacyStatus(current.status, current.scheduled_for)
    const currentRevision = Number(current.revision ?? 1)
    const nextChannel = body.channel ?? current.channel
    const nextFormat = body.format ?? current.format
    const nextAccountId = body.accountId !== undefined ? body.accountId : current.account_id
    const nextScheduledFor = body.scheduledFor !== undefined ? body.scheduledFor : current.scheduled_for
    const nextTimezone = body.timezone ?? current.timezone ?? 'America/Sao_Paulo'
    const manifestLength = Array.isArray(current.media_manifest) ? current.media_manifest.length : 0
    const hasMedia = Boolean(current.media_asset_ref) || manifestLength > 0

    const validation = validateEditorialTransition({
      currentState,
      currentRevision,
      expectedRevision: body.expectedRevision,
      command: body.command,
      approvedBy: current.approved_by,
      approvedRevision: current.approved_revision,
      channel: nextChannel,
      format: nextFormat,
      accountId: nextAccountId,
      hasMedia,
      isExpired: currentState === 'expired',
      scheduledFor: nextScheduledFor,
      timezone: nextTimezone,
      reason: body.reason,
      confirmation: body.confirmation,
      now: input.now,
    })

    if (!validation.ok) {
      await client.query('ROLLBACK')
      return {
        ok: false,
        status: validation.status,
        code: validation.code,
        message: validation.message,
        currentState,
        currentRevision,
      }
    }

    const approving = body.command === 'approve'
    const nextApprovedBy = approving ? actorId : validation.invalidatesApproval ? null : current.approved_by
    const nextApprovedRevision = approving ? validation.nextRevision : validation.invalidatesApproval ? null : current.approved_revision
    const nextApprovedAt = approving ? new Date().toISOString() : validation.invalidatesApproval ? null : undefined
    const clearsBlock =
      body.command === 'schedule' ||
      body.command === 'reschedule' ||
      body.command === 'cancel' ||
      body.command === 'confirm_assisted_publish' ||
      body.command === 'confirm_published'
    const nextBlockedReason = clearsBlock
      ? null
      : body.command === 'block'
        ? (body.reason ?? 'blocked_by_operator')
        : current.blocked_reason

    const externalId = body.confirmation?.externalId ?? null
    const permalink = body.confirmation?.permalink ?? null
    const evidenceJson = body.confirmation
      ? JSON.stringify({
          externalId: body.confirmation.externalId ?? null,
          permalink: body.confirmation.permalink ?? null,
          evidenceNote: body.confirmation.evidenceNote ?? null,
          confirmedBy: actorId,
          confirmedAt: new Date().toISOString(),
          mode: body.command === 'confirm_assisted_publish' ? 'assisted' : 'automatic',
        })
      : null

    const updatedRes = await client.query(
      `UPDATE ${creativesTable}
       SET title = COALESCE($2, title),
           caption = COALESCE($3, caption),
           channel = COALESCE($4, channel),
           format = COALESCE($5, format),
           account_id = CASE WHEN $6::boolean THEN $7::uuid ELSE account_id END,
           scheduled_for = CASE WHEN $8::boolean THEN $9::timestamptz ELSE scheduled_for END,
           timezone = $10,
           status = $11,
           editorial_state = $12,
           revision = $13,
           approved_by = $14,
           approved_revision = $15,
           approved_at = CASE WHEN $16::boolean THEN $17::timestamptz ELSE approved_at END,
           blocked_reason = $18,
           state_reason = COALESCE($19, state_reason),
           external_id = COALESCE($20, external_id),
           ig_media_id = CASE WHEN $20 IS NOT NULL AND $4 = 'instagram' THEN $20 ELSE ig_media_id END,
           external_permalink = COALESCE($21, external_permalink),
           published_at = CASE WHEN $12 = 'published' THEN COALESCE(published_at, now()) ELSE published_at END,
           published_evidence = CASE WHEN $22::jsonb IS NOT NULL THEN $22::jsonb ELSE published_evidence END,
           updated_at = now()
       WHERE id = $1
       RETURNING *`,
      [
        creativeId,
        body.title ?? null,
        body.caption ?? null,
        nextChannel,
        nextFormat,
        body.accountId !== undefined,
        body.accountId ?? null,
        body.scheduledFor !== undefined,
        body.scheduledFor ?? null,
        nextTimezone,
        validation.legacyStatus,
        validation.nextState,
        validation.nextRevision,
        nextApprovedBy,
        nextApprovedRevision,
        nextApprovedAt !== undefined,
        nextApprovedAt ?? null,
        nextBlockedReason,
        body.reason ?? null,
        externalId,
        permalink,
        evidenceJson,
      ],
    )

    await client.query(
      `INSERT INTO ${transitionsTable}(creative_id, from_state, to_state, command, actor_id, revision, reason, destination, metadata)
       VALUES($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb)`,
      [
        creativeId,
        currentState,
        validation.nextState,
        body.command,
        actorId,
        validation.nextRevision,
        body.reason ?? null,
        nextChannel,
        JSON.stringify({ expectedRevision: body.expectedRevision ?? null, scheduledFor: nextScheduledFor, accountId: nextAccountId }),
      ],
    )

    let scheduledTaskKey: string | null = null
    if ((body.command === 'schedule' || body.command === 'reschedule') && nextScheduledFor && nextAccountId) {
      const scheduledIso = new Date(nextScheduledFor).toISOString()
      scheduledTaskKey = `publication.due:${creativeId}:rev:${validation.nextRevision}:${nextAccountId}:${scheduledIso}`
      await client.query(
        `INSERT INTO ${runsTable}(
           task_name, idempotency_key, payload, status, attempt,
           schedule_time, available_at, priority, lane, max_attempts,
           item_id, account_id, updated_at
         )
         VALUES(
           'publication.due', $1, $2::jsonb, 'accepted', 0,
           $3::timestamptz, $3::timestamptz, 100, 'publishing', 5,
           $4::uuid, $5::uuid, now()
         )
         ON CONFLICT (idempotency_key) DO NOTHING`,
        [
          scheduledTaskKey,
          JSON.stringify({
            publicationId: creativeId,
            creativeId,
            revision: validation.nextRevision,
            channel: nextChannel,
            format: nextFormat,
            accountId: nextAccountId,
            scheduledFor: scheduledIso,
          }),
          scheduledIso,
          creativeId,
          nextAccountId,
        ],
      )
    }

    await client.query(
      `INSERT INTO audit_log(actor_id, action, target, before, after)
       VALUES($1, $2, $3, $4::jsonb, $5::jsonb)`,
      [
        actorId,
        `creative.${body.command}`,
        creativeId,
        JSON.stringify({ state: currentState, revision: currentRevision }),
        JSON.stringify({ state: validation.nextState, revision: validation.nextRevision, scheduledTaskKey, reason: body.reason ?? null }),
      ],
    )

    await client.query('COMMIT')
    return {
      ok: true,
      item: updatedRes.rows[0] as Record<string, unknown>,
      editorialState: validation.nextState,
      revision: validation.nextRevision,
      scheduledTaskKey,
    }
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined)
    throw error
  } finally {
    client.release()
  }
}
