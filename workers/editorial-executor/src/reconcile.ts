import type { Pool } from 'pg'
import type { TaskHandler } from '@plataforma/task-runtime'
import {
  createMetaSocialPublisher,
  type MetaSocialPublisher,
  type RecentPost,
  type SocialChannel,
} from '@plataforma/social-publishing'

interface CreativeRow {
  id: string
  status: string
  editorial_state: string | null
  revision: number
  channel: string
  caption: string | null
  title: string | null
  external_id: string | null
}

interface AttemptRow {
  id: string
  container_id: string | null
  state: string
  started_at: string | Date
}

const RECONCILE_WINDOW_MINUTES = 10

function normalizeText(value: string | null | undefined): string {
  return (value ?? '').replace(/\s+/gu, ' ').trim().toLowerCase()
}

function resolveSupportedChannel(raw: string): SocialChannel | null {
  const normalized = raw.trim().toLowerCase()
  if (normalized === 'instagram') return 'instagram'
  if (normalized === 'threads') return 'threads'
  return null
}

/**
 * Reconciliação de resultado incerto: consulta o canal (somente leitura) e só
 * confirma a publicação quando existe exatamente um post compatível com a
 * legenda e posterior ao início da tentativa. Não reenvia nada.
 */
export interface ReconcileDeps {
  publisher?: MetaSocialPublisher | null
  now?: () => Date
}

export function matchRecentPost(posts: RecentPost[], caption: string | null, title: string | null, attemptStartedAt: string | Date): RecentPost[] {
  const expected = normalizeText(caption || title)
  if (!expected) return []
  const startedMs = new Date(attemptStartedAt).getTime() - RECONCILE_WINDOW_MINUTES * 60_000
  return posts.filter((post) => {
    if (normalizeText(post.text) !== expected) return false
    if (!post.timestamp) return true
    const postMs = new Date(post.timestamp).getTime()
    return Number.isFinite(postMs) && postMs >= startedMs
  })
}

export function createPublicationReconcileTaskHandler(pool: Pool, deps: ReconcileDeps = {}): TaskHandler {
  return async (request, context) => {
    const payload = request.payload as { publicationId?: string; creativeId?: string }
    const publicationId = payload.publicationId ?? payload.creativeId ?? request.itemId
    if (!publicationId) throw new Error('publication.reconcile requires publicationId')

    const creativeRes = await pool.query<CreativeRow>(
      `SELECT id, status, editorial_state, revision, channel, caption, title, external_id
       FROM editorial.unified_creatives WHERE id = $1::uuid`,
      [publicationId],
    )
    const creative = creativeRes.rows?.[0]
    if (!creative) throw new Error(`Publication ${publicationId} was not found`)

    if (creative.status === 'published' || creative.editorial_state === 'published') {
      return { result: { ok: true, publicationId, alreadyPublished: true }, events: [] }
    }

    const attemptRes = await pool.query<AttemptRow>(
      `SELECT id, container_id, state, started_at
       FROM editorial.publication_attempts
       WHERE creative_id = $1::uuid
       ORDER BY started_at DESC LIMIT 1`,
      [publicationId],
    )
    const attempt = attemptRes.rows?.[0]
    if (!attempt) {
      return {
        result: { ok: false, publicationId, reason: 'no_attempt_recorded', reconciliationRequired: true },
        events: [],
      }
    }

    const channel = resolveSupportedChannel(creative.channel)
    if (!channel) {
      return { result: { ok: false, publicationId, reason: 'unsupported_channel', channel: creative.channel }, events: [] }
    }

    const publisher = deps.publisher ?? createMetaSocialPublisher()
    if (!publisher) {
      return { result: { ok: false, publicationId, reason: 'publisher_not_configured', reconciliationRequired: true }, events: [] }
    }

    let posts: RecentPost[]
    try {
      posts = await publisher.recentPosts(channel, 25)
    } catch (error) {
      await pool.query(
        `UPDATE editorial.publication_attempts SET response = response || $2::jsonb WHERE id = $1::uuid`,
        [attempt.id, JSON.stringify({ reconcileErrorAt: new Date().toISOString(), reconcileError: error instanceof Error ? error.message.slice(0, 200) : 'channel_error' })],
      )
      return {
        result: { ok: false, publicationId, reason: 'channel_unavailable', reconciliationRequired: true },
        events: [],
      }
    }

    const matches = matchRecentPost(posts, creative.caption, creative.title, attempt.started_at)
    if (matches.length !== 1) {
      const reason = matches.length === 0 ? 'no_matching_post' : 'ambiguous_matches'
      await pool.query(
        `UPDATE editorial.publication_attempts
         SET response = response || $2::jsonb
         WHERE id = $1::uuid`,
        [attempt.id, JSON.stringify({ reconciledAt: new Date().toISOString(), candidateCount: matches.length, reason, checked: posts.length })],
      )
      console.warn(JSON.stringify({ event: 'publication.reconcile.no_evidence', publicationId, reason, candidates: matches.length, runId: context.runId }))
      return {
        result: {
          ok: false,
          publicationId,
          reason,
          candidateCount: matches.length,
          checkedPosts: posts.length,
          reconciliationRequired: true,
        },
        events: [],
      }
    }

    const post = matches[0] as RecentPost
    const evidence = JSON.stringify({
      channel,
      source: 'publication.reconcile',
      externalId: post.id,
      permalink: post.permalink,
      publishedAt: post.timestamp,
      reconciledAt: (deps.now ?? (() => new Date()))().toISOString(),
      containerId: attempt.container_id,
    })

    await pool.query(
      `WITH updated AS (
         UPDATE editorial.unified_creatives
         SET editorial_state = 'published', status = 'published', published_at = COALESCE($3::timestamptz, now()),
             external_id = $2, ig_media_id = CASE WHEN $4 = 'instagram' THEN $2 ELSE ig_media_id END,
             external_permalink = $5, published_evidence = $6::jsonb,
             blocked_reason = NULL, state_reason = 'reconciled_from_channel', updated_at = now()
         WHERE id = $1::uuid
         RETURNING id, revision
       )
       INSERT INTO editorial.editorial_state_transitions(
         creative_id, from_state, to_state, command, actor_id, revision, destination, metadata
       )
       SELECT updated.id, 'uncertain_result', 'published', 'confirm_published', 'publication.reconcile',
              updated.revision, $4, $6::jsonb
       FROM updated`,
      [publicationId, post.id, post.timestamp, channel, post.permalink, evidence],
    )
    await pool.query(
      `UPDATE editorial.publication_attempts
       SET state = 'reconciled', external_id = $2, permalink = $3, settled_at = now(),
           response = response || $4::jsonb
       WHERE id = $1::uuid`,
      [attempt.id, post.id, post.permalink, JSON.stringify({ reconciledAt: new Date().toISOString(), source: 'channel_read' })],
    )
    await pool.query(
      `INSERT INTO audit_log(actor_id, action, target, after) VALUES($1, 'publication.reconciled', $2, $3::jsonb)`,
      ['publication.reconcile', publicationId, JSON.stringify({ externalId: post.id, permalink: post.permalink, containerId: attempt.container_id, runId: context.runId })],
    )

    return {
      result: {
        ok: true,
        publicationId,
        status: 'published',
        externalId: post.id,
        permalink: post.permalink,
        reconciled: true,
      },
      events: [{
        eventKey: `${request.idempotencyKey}:publication.reconciled`,
        eventType: 'publication.reconciled',
        payload: { runId: context.runId, publicationId, channel, externalId: post.id, permalink: post.permalink },
      }],
    }
  }
}
