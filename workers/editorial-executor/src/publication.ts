import type { Pool } from 'pg'
import type { TaskHandler } from '@plataforma/task-runtime'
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
  image_url: string | null
  media_manifest?: Array<{ order?: number; storageRef?: string; url?: string }> | null
}

const DEFAULT_SCHEDULE_GRACE_MINUTES = 15

function scheduleGraceMs(): number {
  const minutes = Number(process.env.PUBLICATION_SCHEDULE_GRACE_MINUTES ?? DEFAULT_SCHEDULE_GRACE_MINUTES)
  return (Number.isFinite(minutes) && minutes >= 0 ? minutes : DEFAULT_SCHEDULE_GRACE_MINUTES) * 60_000
}

async function resolveFindingFingerprint(pool: Pool, publicationId: string): Promise<string | null> {
  const rows = await pool.query<{ fingerprint: string | null }>(
    `SELECT opp.evidence->>'radar_finding_id' AS fingerprint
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

function resolveImageUrls(row: PublicationRow, payloadImageUrl?: string, payloadImageUrls?: string[]): string[] {
  if (Array.isArray(payloadImageUrls) && payloadImageUrls.length > 0) return payloadImageUrls
  if (payloadImageUrl) return [payloadImageUrl]
  if (Array.isArray(row.media_manifest) && row.media_manifest.length > 0) {
    const manifestUrls = [...row.media_manifest]
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .map((item) => item.url ?? (item.storageRef && /^https?:\/\//i.test(item.storageRef) ? item.storageRef : null))
      .filter((u): u is string => Boolean(u))
    if (manifestUrls.length > 0) return manifestUrls
  }
  return row.image_url ? [row.image_url] : []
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
    }
    const publicationId = payload.publicationId ?? request.itemId
    if (!publicationId) throw new Error('publication.due requires publicationId')

    const rows = await pool.query<PublicationRow>(
      `SELECT id, channel, caption, title, status, editorial_state, revision, approved_by,
              approved_revision, scheduled_for, media_manifest, copy_data->>'image_url' AS image_url
       FROM editorial.unified_creatives WHERE id = $1::uuid`,
      [publicationId],
    )
    const row = rows.rows[0]
    if (!row) throw new Error(`Publication ${publicationId} was not found`)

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
    if (
      row.approved_revision !== null &&
      row.approved_revision !== undefined &&
      row.revision !== null &&
      row.revision !== undefined &&
      Number(row.approved_revision) !== Number(row.revision)
    ) {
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
      `SELECT enabled FROM editorial.publication_channel_controls
       WHERE channel = $1
         AND account_id IN (
           COALESCE($2::uuid, '00000000-0000-0000-0000-000000000000'::uuid),
           '00000000-0000-0000-0000-000000000000'::uuid
         )
       ORDER BY (account_id = COALESCE($2::uuid, '00000000-0000-0000-0000-000000000000'::uuid)) DESC
       LIMIT 1`,
      [channel, request.accountId ?? null],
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
    const scheduledMs = row.scheduled_for ? new Date(row.scheduled_for).getTime() : Number.NaN
    const nowMs = clock().getTime()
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
        `SELECT id FROM editorial.pauta_registry
         WHERE status = 'posted' AND sources @> jsonb_build_array(jsonb_build_object('fingerprint', $1))`,
        [fingerprint],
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

    // Tentativa anterior sem desfecho = possível aceite remoto: reconcilia antes de repetir.
    const openAttempts = await pool.query<{ id: string }>(
      `SELECT id FROM editorial.publication_attempts
       WHERE creative_id = $1::uuid AND state = 'started'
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
         WHERE id = $1::uuid
         RETURNING id, revision
       ), attempt AS (
         INSERT INTO editorial.publication_attempts(
           creative_id, revision, channel, account_id, idempotency_key, task_run_id, attempt, state
         )
         SELECT marked.id, marked.revision, $2, $3::uuid, $4, $5::uuid, $6::int, 'started'
         FROM marked
         ON CONFLICT (idempotency_key, attempt) DO UPDATE
           SET state = 'started', started_at = now(), settled_at = NULL
         RETURNING id
       )
       SELECT id AS attempt_id FROM attempt`,
      [
        publicationId,
        channel,
        request.accountId ?? null,
        request.idempotencyKey,
        context.runId ?? null,
        context.attempt ?? 1,
      ],
    )
    const attemptId = startedAttempts?.rows?.[0]?.attempt_id ?? null

    const imageUrls = resolveImageUrls(row, payload.imageUrl, payload.imageUrls)
    const outcome = await publisher.publish({
      channel,
      caption: row.caption ?? row.title ?? '',
      imageUrl: imageUrls.length === 1 ? imageUrls[0] : undefined,
      imageUrls: imageUrls.length > 1 ? imageUrls : undefined,
      approvedBy: row.approved_by,
      externalAccountId: request.accountId,
      idempotencyKey: request.idempotencyKey,
    })

    // CRITICAL: uncertain remote outcome MUST transition to reconciliation state,
    // NEVER throw a retryable exception that could duplicate the post!
    if (outcome.status === 'unknown') {
      await pool.query(
        `WITH updated AS (
           UPDATE editorial.unified_creatives
           SET status = 'uncertain_result',
               editorial_state = 'uncertain_result',
               error = $2,
               external_ref = COALESCE(external_ref, '{}'::jsonb) || $3::jsonb,
               updated_at = now()
           WHERE id = $1::uuid
           RETURNING id, revision
         )
         INSERT INTO editorial.editorial_state_transitions(
           creative_id, from_state, to_state, command, actor_id, revision, reason, destination
         )
         SELECT updated.id, 'dispatching', 'uncertain_result', 'mark_uncertain', 'publication.due',
                updated.revision, $2, $4
         FROM updated`,
        [
          publicationId,
          outcome.error ?? 'Outcome unknown; reconciliation required',
          JSON.stringify({
            channel,
            reconciliationId: outcome.reconciliationId ?? null,
            attempts: outcome.attempts,
            markedUncertainAt: nowMs,
          }),
          channel,
        ],
      )
      if (attemptId) {
        await pool.query(
          `UPDATE editorial.publication_attempts
           SET state = 'uncertain', container_id = $2, error = $3, settled_at = now()
           WHERE id = $1::uuid`,
          [attemptId, outcome.reconciliationId ?? null, outcome.error ?? null],
        )
      }
      await pool.query(
        `INSERT INTO audit_log(actor_id, action, target, after)
         VALUES($1, 'publication.uncertain', $2, $3::jsonb)`,
        [
          'publication.due',
          publicationId,
          JSON.stringify({ reconciliationId: outcome.reconciliationId ?? null, runId: context.runId, error: outcome.error }),
        ],
      )
      return {
        result: {
          ok: false,
          publicationId,
          status: 'uncertain_result',
          reconciliationId: outcome.reconciliationId ?? null,
          reconciliationRequired: true,
        },
        events: [{
          eventKey: `${request.idempotencyKey}:publication.uncertain`,
          eventType: 'publication.uncertain',
          payload: {
            runId: context.runId,
            publicationId,
            channel,
            reconciliationId: outcome.reconciliationId ?? null,
          },
        }],
      }
    }

    if (outcome.status !== 'published' || !outcome.externalId) {
      if (attemptId) {
        await pool.query(
          `UPDATE editorial.publication_attempts
           SET state = 'failed', error = $2, settled_at = now()
           WHERE id = $1::uuid`,
          [attemptId, outcome.error ?? `Meta publish ${outcome.status}`],
        )
      }
      throw new Error(`Meta publish ${outcome.status}: ${outcome.error ?? 'unknown'} (reconciliation=${outcome.reconciliationId ?? 'none'})`)
    }

    const evidence = JSON.stringify({
      channel,
      attempts: outcome.attempts,
      permalink: outcome.permalink ?? null,
      externalId: outcome.externalId,
      source: 'publication.due',
      publishedAt: clock().toISOString(),
    })

    await pool.query(
      `WITH updated AS (
         UPDATE editorial.unified_creatives
         SET editorial_state='published', status='published', published_at=now(),
             ig_media_id=$2, external_id=COALESCE(external_id, $2), external_permalink=$3,
             published_evidence=$4::jsonb, blocked_reason=NULL, state_reason=NULL,
             approved_revision=COALESCE(approved_revision, revision),
             external_ref=COALESCE(external_ref,'{}'::jsonb)||$5::jsonb,
             updated_at=now()
         WHERE id=$1::uuid
         RETURNING id, revision
       )
       INSERT INTO editorial.editorial_state_transitions(
         creative_id, from_state, to_state, command, actor_id, revision, destination, metadata
       )
       SELECT updated.id, 'dispatching', 'published', 'confirm_published', 'publication.due',
              updated.revision, $6, $4::jsonb
       FROM updated`,
      [
        publicationId,
        outcome.externalId,
        outcome.permalink ?? null,
        evidence,
        JSON.stringify({ channel, attempts: outcome.attempts, permalink: outcome.permalink ?? null }),
        channel,
      ],
    )
    if (attemptId) {
      await pool.query(
        `UPDATE editorial.publication_attempts
         SET state = 'published', external_id = $2, permalink = $3, settled_at = now()
         WHERE id = $1::uuid`,
        [attemptId, outcome.externalId, outcome.permalink ?? null],
      )
    }
    await pool.query(
      `INSERT INTO audit_log(actor_id,action,target,after) VALUES($1,'publication.published',$2,$3::jsonb)`,
      ['publication.due', publicationId, JSON.stringify({ mediaId: outcome.externalId, permalink: outcome.permalink ?? null, runId: context.runId })],
    )
    if (fingerprint) {
      await pool.query(
        `UPDATE editorial.pauta_registry SET status='posted', last_seen_at=now(), updated_at=now()
         WHERE sources @> jsonb_build_array(jsonb_build_object('fingerprint', $1))`,
        [fingerprint],
      )
    }
    return {
      result: { ok: true, publicationId, mediaId: outcome.externalId, attempts: outcome.attempts },
      events: [{
        eventKey: `${request.idempotencyKey}:publication.published`,
        eventType: 'publication.published',
        payload: { runId: context.runId, publicationId, mediaId: outcome.externalId, permalink: outcome.permalink ?? null },
      }],
    }
  }
}
