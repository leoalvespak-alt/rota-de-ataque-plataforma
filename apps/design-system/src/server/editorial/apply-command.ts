import type { Pool } from 'pg'
import { editorialTable } from '@/db/schema-names'
import {
  fromLegacyStatus,
  channelRequiresVisualMedia,
  validateEditorialTransition,
  type EditorialCommand,
  type EditorialState,
} from '../../../../../packages/shared/src/editorial-lifecycle.ts'
import { editorialApprovalIssues } from '../../../../../packages/shared/src/factual-packet.ts'

export interface DesignCommandInput {
  creativeId: string
  actorId: string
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
  confirmation?: { externalId?: string; permalink?: string; evidenceNote?: string }
  now?: Date
}

export type DesignCommandResult =
  | { ok: true; item: Record<string, unknown>; editorialState: EditorialState; revision: number; scheduledTaskKey: string | null }
  | { ok: false; status: 400 | 404 | 409; code: string; message: string; currentState?: string; currentRevision?: number }

interface CreativeRow {
  id: string
  status: string
  editorial_state: string | null
  revision: number
  approved_by: string | null
  approved_revision: number | null
  account_id: string | null
  channel: string | null
  format: string | null
  scheduled_for: string | null
  timezone: string | null
  media_asset_ref: string | null
  media_manifest: unknown[] | null
  blocked_reason: string | null
  caption: string | null
  copy_data: unknown
}

/**
 * Caminho único de escrita de estado editorial dentro do Design System.
 * Espelha `apps/web/src/lib/editorial-command.ts` (os dois apps não podem
 * compartilhar módulos por regra do monorepo); as REGRAS vêm do contrato
 * canônico em `packages/shared` e a paridade é coberta por teste.
 */
export async function applyDesignEditorialCommand(pool: Pool, input: DesignCommandInput): Promise<DesignCommandResult> {
  const client = await pool.connect()
  const { creativeId, actorId } = input
  try {
    await client.query('BEGIN')
    if (['edit', 'approve', 'schedule', 'reschedule', 'cancel'].includes(input.command) && input.expectedRevision === undefined) {
      await client.query('ROLLBACK')
      return { ok: false, status: 400, code: 'revision_required', message: 'Informe a revisão esperada.' }
    }
    if (['approve', 'schedule', 'reschedule'].includes(input.command) &&
        [input.title, input.caption, input.channel, input.format, input.accountId].some((value) => value !== undefined)) {
      await client.query('ROLLBACK')
      return { ok: false, status: 400, code: 'separate_edit_required', message: 'Salve as alterações antes de aprovar ou agendar.' }
    }
    const creativesTable = editorialTable('unified_creatives')
    const transitionsTable = editorialTable('editorial_state_transitions')
    const runsTable = editorialTable('task_runs')

    const current = (await client.query<CreativeRow>(
      `SELECT id, status, editorial_state, revision, approved_by, approved_revision, account_id,
              channel, format, scheduled_for::text, timezone, media_asset_ref, media_manifest, blocked_reason, caption, copy_data
       FROM ${creativesTable} WHERE id=$1 FOR UPDATE`,
      [creativeId],
    )).rows[0]

    if (!current) {
      await client.query('ROLLBACK')
      return { ok: false, status: 404, code: 'not_found', message: 'Criativo não encontrado.' }
    }

    const currentState = (current.editorial_state as EditorialState | null) ?? fromLegacyStatus(current.status, current.scheduled_for)
    const currentRevision = Number(current.revision ?? 1)
    const nextChannel = input.channel ?? current.channel
    const nextFormat = input.format ?? current.format
    const nextAccountId = input.accountId !== undefined ? input.accountId : current.account_id
    const nextScheduledFor = input.scheduledFor !== undefined ? input.scheduledFor : current.scheduled_for
    const nextTimezone = input.timezone ?? current.timezone ?? 'America/Sao_Paulo'
    const manifestLength = Array.isArray(current.media_manifest) ? current.media_manifest.length : 0
    const hasMedia = Boolean(current.media_asset_ref) || manifestLength > 0
    if (['approve','schedule','reschedule'].includes(input.command)) {
      const issues = editorialApprovalIssues(current.caption, current.copy_data)
      const visual = channelRequiresVisualMedia(nextChannel, nextFormat)
      const media = visual ? (await client.query<{ valid: boolean }>(
        'SELECT editorial.has_reviewed_media($1,$2) AS valid', [creativeId,currentRevision],
      )).rows[0]?.valid : true
      if (issues.length || !media) {
        await client.query('ROLLBACK')
        return { ok: false, status: 409, code: 'review_evidence_required', message: [...issues, ...(!media ? ['visual_qa_required'] : [])].join(', ') }
      }
    }

    const validation = validateEditorialTransition({
      currentState,
      currentRevision,
      expectedRevision: input.expectedRevision,
      command: input.command,
      approvedBy: current.approved_by,
      approvedRevision: current.approved_revision,
      channel: nextChannel,
      format: nextFormat,
      accountId: nextAccountId,
      hasMedia,
      isExpired: currentState === 'expired',
      scheduledFor: nextScheduledFor,
      timezone: nextTimezone,
      reason: input.reason,
      confirmation: input.confirmation,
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

    const approving = input.command === 'approve'
    const nextApprovedBy = approving ? actorId : validation.invalidatesApproval ? null : current.approved_by
    const nextApprovedRevision = approving ? validation.nextRevision : validation.invalidatesApproval ? null : current.approved_revision
    const clearsBlock =
      input.command === 'schedule' ||
      input.command === 'reschedule' ||
      input.command === 'cancel' ||
      input.command === 'confirm_assisted_publish' ||
      input.command === 'confirm_published'
    const nextBlockedReason = clearsBlock
      ? null
      : input.command === 'block'
        ? (input.reason ?? 'blocked_by_operator')
        : current.blocked_reason
    const evidenceJson = input.confirmation
      ? JSON.stringify({
          externalId: input.confirmation.externalId ?? null,
          permalink: input.confirmation.permalink ?? null,
          evidenceNote: input.confirmation.evidenceNote ?? null,
          confirmedBy: actorId,
          confirmedAt: new Date().toISOString(),
          mode: input.command === 'confirm_assisted_publish' ? 'assisted' : 'automatic',
        })
      : null

    const updated = await client.query(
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
           external_permalink = COALESCE($21, external_permalink),
           published_at = CASE WHEN $12 = 'published' THEN COALESCE(published_at, now()) ELSE published_at END,
           published_evidence = CASE WHEN $22::jsonb IS NOT NULL THEN $22::jsonb ELSE published_evidence END,
           updated_at = now()
       WHERE id = $1
       RETURNING *`,
      [
        creativeId,
        input.title ?? null,
        input.caption ?? null,
        nextChannel,
        nextFormat,
        input.accountId !== undefined,
        input.accountId ?? null,
        input.scheduledFor !== undefined,
        input.scheduledFor ?? null,
        nextTimezone,
        validation.legacyStatus,
        validation.nextState,
        validation.nextRevision,
        nextApprovedBy,
        nextApprovedRevision,
        approving,
        approving ? new Date().toISOString() : null,
        nextBlockedReason,
        input.reason ?? null,
        input.confirmation?.externalId ?? null,
        input.confirmation?.permalink ?? null,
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
        input.command,
        actorId,
        validation.nextRevision,
        input.reason ?? null,
        nextChannel,
        JSON.stringify({
          source: 'design-system',
          expectedRevision: input.expectedRevision ?? null,
          scheduledFor: nextScheduledFor,
          accountId: nextAccountId,
        }),
      ],
    )

    let scheduledTaskKey: string | null = null
    const generation = (input.command === 'schedule' || input.command === 'reschedule') ? randomUUID() : null
    await client.query(`UPDATE ${creativesTable} SET schedule_generation=$2::uuid WHERE id=$1::uuid`, [creativeId, generation])
    await client.query(`UPDATE ${runsTable} SET status='completed', completed_at=now(), updated_at=now(),
      result='{"superseded":true}'::jsonb WHERE task_name='publication.due' AND item_id=$1::uuid
      AND status IN ('accepted','retry_scheduled')`, [creativeId])
    if ((input.command === 'schedule' || input.command === 'reschedule') && nextScheduledFor && nextAccountId) {
      const scheduledIso = new Date(nextScheduledFor).toISOString()
      scheduledTaskKey = `publication.due:${creativeId}:${generation}`
      await client.query(
        `INSERT INTO ${runsTable}(
           task_name, idempotency_key, payload, status, attempt,
           schedule_time, available_at, priority, lane, max_attempts,
           item_id, account_id, revision_id, updated_at
         )
         VALUES(
           'publication.due', $1, $2::jsonb, 'accepted', 0,
           $3::timestamptz, $3::timestamptz, 100, 'publishing', 5,
           $4::uuid, $5::uuid, $6::uuid, now()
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
            scheduleGeneration: generation,
            requestedFrom: 'design-system',
          }),
          scheduledIso,
          creativeId,
          nextAccountId,
          generation,
        ],
      )
    }

    await client.query(
      `INSERT INTO audit_log(actor_id, action, target, before, after)
       VALUES($1, $2, $3, $4::jsonb, $5::jsonb)`,
      [
        actorId,
        `creative.${input.command}`,
        creativeId,
        JSON.stringify({ state: currentState, revision: currentRevision }),
        JSON.stringify({
          state: validation.nextState,
          revision: validation.nextRevision,
          scheduledTaskKey,
          reason: input.reason ?? null,
          source: 'design-system',
        }),
      ],
    )

    await client.query('COMMIT')
    return {
      ok: true,
      item: updated.rows[0] as Record<string, unknown>,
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
import { randomUUID } from 'node:crypto'
