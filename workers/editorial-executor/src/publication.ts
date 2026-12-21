import type { Pool } from 'pg'
import type { TaskHandler } from '@plataforma/task-runtime'
import { settlePublication } from './publication-settlement.js'
import { editorialApprovalIssues } from '@plataforma/shared'
import {
  createMetaSocialPublisher,
  type MetaSocialPublisher,
  type SocialChannel,
} from '@plataforma/social-publishing'

interface PublicationRow {
  id: string
  channel: string
  caption: string | null
  title: string | null
  status: string
  editorial_state?: string | null
  revision?: number | null
  approved_by: string | null
  approved_revision?: number | null
  scheduled_for: string | Date | null
  account_id: string | null
  format: string | null
  schedule_generation: string | null
  image_url: string | null
  media_manifest?: Array<{ order?: number; storageRef?: string; url?: string }> | null
  copy_data: unknown
}

const DEFAULT_SCHEDULE_GRACE_MINUTES = 15

function scheduleGraceMs(): number {
  const minutes = Number(process.env.PUBLICATION_SCHEDULE_GRACE_MINUTES ?? DEFAULT_SCHEDULE_GRACE_MINUTES)
  return (Number.isFinite(minutes) && minutes >= 0 ? minutes : DEFAULT_SCHEDULE_GRACE_MINUTES) * 60_000
}

async function resolveFindingFingerprint(pool: Pool, publicationId: string): Promise<string | null> {
  const rows = await pool.query<{ fingerprint: string | null }>(
    `SELECT opp.evidence->>'source_hash' AS fingerprint
     FROM editorial.unified_creatives uc
     JOIN editorial.content_items item ON item.id = uc.content_item_id
     JOIN content_opportunities opp ON opp.id = item.opportunity_id
     WHERE uc.id = $1::uuid`,
    [publicationId],
  )
  return rows.rows[0]?.fingerprint ?? null
}

function resolveSupportedChannel(raw: string): SocialChannel | null {
  const normalized = raw.trim().toLowerCase()
  if (normalized === 'instagram') return 'instagram'
  if (normalized === 'threads') return 'threads'
  return null
}

export function resolveApprovedFormat(channel: SocialChannel, format: string | null): string | null {
  const value = (format ?? '').trim().toLowerCase()
  if (channel === 'threads') return ['threads_text', 'text', 'texto'].includes(value) ? 'threads_text' : null
  if (['instagram_feed', 'feed', 'static', 'estatico', 'estático'].includes(value)) return 'instagram_feed'
  if (['instagram_carousel', 'carousel', 'carrossel'].includes(value)) return 'instagram_carousel'
  return null
}

function resolveImageUrls(row: PublicationRow): string[] {
  if (Array.isArray(row.media_manifest) && row.media_manifest.length > 0) {
    const manifestUrls = [...row.media_manifest]
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .map((item) => item.url ?? (item.storageRef && /^https?:\/\//i.test(item.storageRef) ? item.storageRef : null))
      .filter((u): u is string => Boolean(u))
    if (manifestUrls.length > 0) return manifestUrls
  }
  return []
}

export interface PublicationHandlerDeps {
  publisher?: MetaSocialPublisher | null
  now?: () => Date
}

export function createPublicationDueTaskHandler(pool: Pool, deps: PublicationHandlerDeps = {}): TaskHandler {
  const clock = deps.now ?? (() => new Date())
  return async (request, context) => {
    const payload = request.payload as {
      publicationId?: string
      imageUrl?: string
      imageUrls?: string[]
      revision?: number
      scheduleGeneration?: string
      scheduledFor?: string
      accountId?: string
      channel?: string
      format?: string
    }
    const publicationId = payload.publicationId ?? request.itemId
    if (!publicationId) throw new Error('publication.due requires publicationId')

    const rows = await pool.query<PublicationRow>(
      `SELECT id, channel, caption, title, status, editorial_state, revision, approved_by,
              approved_revision, scheduled_for, account_id, format, schedule_generation, media_manifest, copy_data, copy_data->>'image_url' AS image_url
       FROM editorial.unified_creatives WHERE id = $1::uuid`,
      [publicationId],
    )
    const row = rows.rows[0]
    if (!row) throw new Error(`Publication ${publicationId} was not found`)

    const scheduledMs = row.scheduled_for ? new Date(row.scheduled_for).getTime() : Number.NaN
    const nowMs = clock().getTime()
    if (!row.schedule_generation || payload.scheduleGeneration !== row.schedule_generation ||
        !row.account_id || payload.accountId !== row.account_id || request.accountId !== row.account_id ||
        payload.channel !== row.channel || payload.format !== row.format ||
        payload.revision !== row.revision || !payload.scheduledFor || !Number.isFinite(scheduledMs) ||
        new Date(payload.scheduledFor).getTime() !== scheduledMs ||
        (request.scheduleTime && new Date(request.scheduleTime).getTime() !== scheduledMs) || scheduledMs > nowMs) {
      return { result: { ok: false, publicationId, reason: 'superseded_or_not_due' }, events: [] }
    }

    if (row.status === 'published' || row.editorial_state === 'published') {
      return { result: { ok: true, publicationId, alreadyPublished: true }, events: [] }
    }
    if (row.status === 'uncertain_result' || row.editorial_state === 'uncertain_result') {
      // Never blindly re-publish an item awaiting remote reconciliation.
      return {
        result: { ok: false, publicationId, status: 'uncertain_result', reconciliationRequired: true },
        events: [],
      }
    }
    if (!['scheduled', 'approved'].includes(row.status)) {
      throw new Error(`Publication ${publicationId} is not releasable (status=${row.status})`)
    }
    if (!row.approved_by || !row.approved_by.trim()) {
      throw new Error(`Publication ${publicationId} needs approval before release`)
    }
    if (
      payload.revision !== undefined &&
      row.revision !== undefined &&
      row.revision !== null &&
      Number(payload.revision) !== Number(row.revision)
    ) {
      throw new Error(`Publication ${publicationId} revision mismatch (scheduled=${payload.revision}, current=${row.revision})`)
    }

    // Aprovação precisa valer para a revisão vigente: editar depois de aprovar bloqueia o envio.
    if (row.approved_revision == null || row.revision == null || Number(row.approved_revision) !== Number(row.revision)) {
      return {
        result: {
          ok: false,
          publicationId,
          status: 'blocked',
          blockedReason: 'stale_approval',
          approvedRevision: Number(row.approved_revision),
          revision: Number(row.revision),
        },
        events: [{
          eventKey: `${request.idempotencyKey}:publication.blocked`,
          eventType: 'publication.blocked',
          payload: {
            runId: context.runId,
            publicationId,
            reason: 'stale_approval',
            approvedRevision: Number(row.approved_revision),
            revision: Number(row.revision),
          },
        }],
      }
    }

    // Never fall back unknown channels to Instagram.
    const channel = resolveSupportedChannel(row.channel)
    if (!channel) {
      throw new Error(`Unsupported publication channel: ${row.channel}`)
    }

    // Capacidade por canal/conta: sem linha habilitada, nada sai (kill switch por conta/canal).
    const controls = await pool.query<{ enabled: boolean }>(
      `SELECT enabled FROM editorial.publication_channel_controls WHERE channel=$1 AND account_id=$2::uuid`,
      [channel, row.account_id],
    )
    if (controls.rows?.[0]?.enabled !== true) {
      return {
        result: {
          ok: false,
          publicationId,
          status: 'blocked',
          blockedReason: 'channel_not_enabled',
          channel,
          accountId: request.accountId ?? null,
        },
        events: [{
          eventKey: `${request.idempotencyKey}:publication.blocked`,
          eventType: 'publication.blocked',
          payload: { runId: context.runId, publicationId, channel, reason: 'channel_not_enabled', accountId: request.accountId ?? null },
        }],
      }
    }

    // Item vencido nunca é publicado automaticamente: vai para `expired` com motivo.
    if (Number.isFinite(scheduledMs) && scheduledMs < nowMs - scheduleGraceMs()) {
      await pool.query(
        `WITH updated AS (
           UPDATE editorial.unified_creatives
           SET editorial_state = 'expired', status = 'expired', state_reason = 'expired_schedule',
               blocked_reason = 'expired_schedule', updated_at = now()
           WHERE id = $1::uuid
           RETURNING id, revision
         )
         INSERT INTO editorial.editorial_state_transitions(
           creative_id, from_state, to_state, command, actor_id, revision, reason
         )
         SELECT updated.id, $2, 'expired', 'expire', 'publication.due', updated.revision, 'expired_schedule'
         FROM updated`,
        [publicationId, row.editorial_state ?? row.status],
      )
      await pool.query(
        `INSERT INTO audit_log(actor_id, action, target, after)
         VALUES($1, 'publication.expired', $2, $3::jsonb)`,
        ['publication.due', publicationId, JSON.stringify({ runId: context.runId, scheduledFor: row.scheduled_for })],
      )
      return {
        result: { ok: false, publicationId, status: 'expired', expired: true, scheduledFor: row.scheduled_for },
        events: [{
          eventKey: `${request.idempotencyKey}:publication.expired`,
          eventType: 'publication.expired',
          payload: { runId: context.runId, publicationId, channel, scheduledFor: row.scheduled_for },
        }],
      }
    }

    const fingerprint = await resolveFindingFingerprint(pool, publicationId)
    if (fingerprint) {
      const covered = await pool.query<{ id: string }>(
        `SELECT a.id FROM editorial.publication_attempts a
         JOIN editorial.unified_creatives c ON c.id=a.creative_id
         JOIN editorial.content_items i ON i.id=c.content_item_id
         JOIN content_opportunities o ON o.id=i.opportunity_id
         WHERE o.evidence->>'source_hash'=$1 AND a.channel=$2 AND a.account_id=$3::uuid
           AND a.revision=$4 AND a.creative_id<>$5::uuid AND a.state IN ('published','reconciled') LIMIT 1`,
        [fingerprint, channel, row.account_id, row.revision, publicationId],
      )
      if ((covered.rowCount ?? 0) > 0) {
        await pool.query(
          `UPDATE editorial.unified_creatives SET status='rejected', editorial_state='cancelled',
             curation_status='duplicate_of_posted' WHERE id=$1::uuid`,
          [publicationId],
        )
        return { result: { ok: true, publicationId, duplicateOfPosted: true }, events: [] }
      }
    }

    const publisher = deps.publisher ?? createMetaSocialPublisher()
    if (!publisher) throw new Error('Meta social publishing is not configured')

    const account = (await pool.query<{ role: string; status: string; meta_ig_user_id: string | null; threads_user_id: string | null }>(
      `SELECT role,status,meta_ig_user_id,threads_user_id FROM public.accounts WHERE id=$1::uuid`, [row.account_id],
    )).rows[0]
    const remoteAccountId = channel === 'instagram' ? account?.meta_ig_user_id : account?.threads_user_id
    const format = resolveApprovedFormat(channel, row.format)
    if (!account || account.role !== 'actor' || account.status !== 'HEALTHY' || !remoteAccountId ||
        !publisher.isAccountConfigured(channel, remoteAccountId) || !format) {
      return { result: { ok: false, publicationId, reason: 'account_or_format_unverified' }, events: [] }
    }
    const imageUrls = resolveImageUrls(row)
    const evidenceIssues = editorialApprovalIssues(row.caption, row.copy_data)
    const mediaVerified = channel === 'instagram' ? (await pool.query<{ valid: boolean }>(
      "SELECT editorial.has_reviewed_media($1,$2) AND payload->'visual_review'->>'revision'=$2::text AS valid FROM editorial.unified_creatives WHERE id=$1", [publicationId,row.revision],
    )).rows[0]?.valid : true
    if (evidenceIssues.length || !mediaVerified) return { result: { ok: false, publicationId, reason: 'review_evidence_required' }, events: [] }
    const compatible = format === 'instagram_feed' ? imageUrls.length === 1
      : format === 'instagram_carousel' ? imageUrls.length >= 2 && imageUrls.length <= 10 : imageUrls.length === 0
    if (!compatible) return { result: { ok: false, publicationId, reason: 'media_format_mismatch' }, events: [] }

    // Tentativa anterior sem desfecho = possível aceite remoto: reconcilia antes de repetir.
    const openAttempts = await pool.query<{ id: string }>(
      `SELECT id FROM editorial.publication_attempts
       WHERE creative_id = $1::uuid AND state IN ('started','container_created','uncertain')
       ORDER BY started_at DESC LIMIT 1`,
      [publicationId],
    )
    if ((openAttempts.rows?.length ?? 0) > 0) {
      await pool.query(
        `WITH updated AS (
           UPDATE editorial.unified_creatives
           SET status = 'uncertain_result', editorial_state = 'uncertain_result',
               error = $2, state_reason = 'open_attempt_found', updated_at = now()
           WHERE id = $1::uuid
           RETURNING id, revision
         )
         INSERT INTO editorial.editorial_state_transitions(
           creative_id, from_state, to_state, command, actor_id, revision, reason
         )
         SELECT updated.id, 'dispatching', 'uncertain_result', 'mark_uncertain', 'publication.due', updated.revision, 'open_attempt_found'
         FROM updated`,
        [publicationId, 'Tentativa anterior sem desfecho; consulte o canal antes de repetir.'],
      )
      return {
        result: { ok: false, publicationId, status: 'uncertain_result', reconciliationRequired: true },
        events: [{
          eventKey: `${request.idempotencyKey}:publication.uncertain`,
          eventType: 'publication.uncertain',
          payload: { runId: context.runId, publicationId, channel, reason: 'open_attempt_found' },
        }],
      }
    }

    // Persiste a tentativa ANTES de qualquer chamada externa.
    const startedAttempts = await pool.query<{ attempt_id: string | null }>(
      `WITH marked AS (
         UPDATE editorial.unified_creatives
         SET editorial_state = 'dispatching', updated_at = now()
         WHERE id = $1::uuid AND editorial_state='scheduled' AND status='scheduled'
           AND revision=$7 AND approved_revision=$7 AND account_id=$3::uuid
           AND schedule_generation=$8::uuid AND scheduled_for=$9::timestamptz AND scheduled_for <= now()
           AND EXISTS (SELECT 1 FROM editorial.publication_channel_controls c
             WHERE c.channel=$2 AND c.account_id=$3::uuid AND c.enabled)
           AND NOT EXISTS (SELECT 1 FROM editorial.finding_workflows w
             WHERE w.creative_id=$1::uuid AND w.state='superseded')
         RETURNING id, revision
       ), attempt AS (
         INSERT INTO editorial.publication_attempts(
           creative_id, revision, channel, account_id, idempotency_key, task_run_id, attempt, state,
           schedule_generation, remote_account_id, approved_format
         )
         SELECT marked.id, marked.revision, $2, $3::uuid, $4, $5::uuid, $6::int, 'started', $8::uuid, $10, $11
         FROM marked
         ON CONFLICT (idempotency_key, attempt) DO NOTHING
         RETURNING id
       )
       SELECT id AS attempt_id FROM attempt`,
      [
        publicationId,
        channel,
        row.account_id,
        request.idempotencyKey,
        context.runId ?? null,
        context.attempt ?? 1,
        row.revision, row.schedule_generation, row.scheduled_for, remoteAccountId, format,
      ],
    )
    const attemptId = startedAttempts?.rows?.[0]?.attempt_id ?? null
    if (!attemptId) return { result: { ok: false, publicationId, reason: 'claim_lost' }, events: [] }
    const settlement = {
      publicationId, attemptId, revision: Number(row.revision), generation: row.schedule_generation!,
      runId: context.runId, channel,
    }
    let outcome: Awaited<ReturnType<MetaSocialPublisher['publish']>>
    try {
      outcome = await publisher.publish({
        channel, caption: row.caption ?? row.title ?? '',
        imageUrl: imageUrls.length === 1 ? imageUrls[0] : undefined,
        imageUrls: imageUrls.length > 1 ? imageUrls : undefined,
        approvedBy: row.approved_by, externalAccountId: remoteAccountId, format,
        idempotencyKey: request.idempotencyKey,
        onContainerCreated: async (id) => {
          const saved = await pool.query(`UPDATE editorial.publication_attempts SET container_id=$2,state='container_created'
            WHERE id=$1::uuid AND state='started' RETURNING id`, [attemptId, id])
          if (!saved.rows[0]) throw new Error('Publication attempt no longer owns the container')
        },
      })
    } catch {
      await settlePublication(pool, { ...settlement, state: 'uncertain_result',
        eventKey: `${request.idempotencyKey}:publication.uncertain`, error: 'remote_outcome_unknown',
        evidence: { reason: 'remote_outcome_unknown' } })
      return { result: { ok: false, publicationId, status: 'uncertain_result', reconciliationRequired: true }, events: [] }
    }
    if (outcome.status === 'published' && outcome.externalId) {
      // O recibo remoto é salvo antes de atualizar o restante do estado.
      await pool.query(`UPDATE editorial.publication_attempts SET external_id=$2, permalink=$3, state='uncertain'
        WHERE id=$1::uuid AND state IN ('started','container_created')`, [attemptId, outcome.externalId, outcome.permalink ?? null])
      const saved = await settlePublication(pool, { ...settlement, state: 'published',
        eventKey: `${request.idempotencyKey}:publication.published`, externalId: outcome.externalId,
        permalink: outcome.permalink, evidence: { externalId: outcome.externalId, permalink: outcome.permalink ?? null, attempts: outcome.attempts } })
      return { result: { ok: saved, publicationId, mediaId: outcome.externalId, reconciliationRequired: !saved }, events: [] }
    }
    const uncertain = outcome.status === 'unknown' || Boolean(outcome.reconciliationId)
    const state = uncertain ? 'uncertain_result' : 'failed'
    await settlePublication(pool, { ...settlement, state,
      eventKey: `${request.idempotencyKey}:publication.${uncertain ? 'uncertain' : 'failed'}`,
      containerId: outcome.reconciliationId, error: outcome.error ?? 'remote_rejected',
      evidence: { containerId: outcome.reconciliationId ?? null, reason: outcome.error ?? 'remote_rejected' } })
    return { result: { ok: false, publicationId, status: state, reconciliationRequired: uncertain }, events: [] }
  }
}
