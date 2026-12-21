import type { Pool } from 'pg'
import type { TaskHandler } from '@plataforma/task-runtime'
import { createMetaSocialPublisher, type MetaSocialPublisher, type RecentPost, type SocialChannel } from '@plataforma/social-publishing'
import { settlePublication } from './publication-settlement.js'

interface CreativeRow { id: string; status: string; editorial_state: string | null; revision: number; channel: string; caption: string | null; title: string | null; schedule_generation: string | null; account_id: string | null }
interface AttemptRow { id: string; container_id: string | null; external_id: string | null; remote_account_id: string | null; account_id: string | null; revision: number; schedule_generation: string | null; state: string; started_at: string | Date }
export interface ReconcileDeps { publisher?: MetaSocialPublisher | null; now?: () => Date }

function normalizeText(value: string | null | undefined): string { return (value ?? '').replace(/\s+/gu, ' ').trim().toLowerCase() }
function resolveChannel(raw: string): SocialChannel | null {
  const channel = raw.trim().toLowerCase()
  return channel === 'instagram' || channel === 'threads' ? channel : null
}

/** A legenda serve apenas para apresentar candidatos ao operador. */
export function matchRecentPost(posts: RecentPost[], caption: string | null, title: string | null, startedAt: string | Date): RecentPost[] {
  const expected = normalizeText(caption || title)
  const start = new Date(startedAt).getTime()
  if (!expected || !Number.isFinite(start)) return []
  return posts.filter(post => {
    const time = post.timestamp ? new Date(post.timestamp).getTime() : Number.NaN
    return normalizeText(post.text) === expected && Number.isFinite(time) && time >= start
  })
}

export function createPublicationReconcileTaskHandler(pool: Pool, deps: ReconcileDeps = {}): TaskHandler {
  return async (request, context) => {
    const payload = request.payload as { publicationId?: string; creativeId?: string; checks?: number }
    const publicationId = payload.publicationId ?? payload.creativeId ?? request.itemId
    if (!publicationId) throw new Error('publication.reconcile requires publicationId')
    const creative = (await pool.query<CreativeRow>(`SELECT id,status,editorial_state,revision,channel,caption,title,
      schedule_generation,account_id FROM editorial.unified_creatives WHERE id=$1::uuid`, [publicationId])).rows[0]
    if (!creative) throw new Error(`Publication ${publicationId} was not found`)
    if (creative.editorial_state === 'published') return { result: { ok: true, publicationId, alreadyPublished: true }, events: [] }
    const attempt = (await pool.query<AttemptRow>(`SELECT id,container_id,external_id,remote_account_id,account_id,revision,
      schedule_generation,state,started_at FROM editorial.publication_attempts WHERE creative_id=$1::uuid
      ORDER BY started_at DESC LIMIT 1`, [publicationId])).rows[0]
    const manual = (reason: string) => ({ result: { ok: false, publicationId, reason, reconciliationRequired: true }, events: [] })
    if (!attempt || !attempt.schedule_generation || attempt.schedule_generation !== creative.schedule_generation ||
        attempt.revision !== creative.revision || !attempt.account_id || attempt.account_id !== creative.account_id ||
        !['dispatching','uncertain_result'].includes(creative.editorial_state ?? '')) return manual('attempt_mismatch')
    const channel = resolveChannel(creative.channel)
    const publisher = deps.publisher ?? createMetaSocialPublisher()
    if (!channel || !publisher || !attempt.remote_account_id || !publisher.isAccountConfigured(channel, attempt.remote_account_id)) {
      return manual('account_unverified')
    }
    const account = (await pool.query<{ role: string; status: string; remote_id: string | null }>(
      `SELECT role,status,CASE WHEN $2='instagram' THEN meta_ig_user_id ELSE threads_user_id END AS remote_id
       FROM public.accounts WHERE id=$1::uuid`, [attempt.account_id, channel],
    )).rows[0]
    if (!account || account.role !== 'actor' || account.status !== 'HEALTHY' || account.remote_id !== attempt.remote_account_id) return manual('account_unverified')
    let posts: RecentPost[]
    try { posts = await publisher.recentPosts(channel, 50, attempt.remote_account_id) }
    catch { return manual('channel_unavailable') }
    const start = new Date(attempt.started_at).getTime()
    const confirmed = attempt.external_id ? posts.find(post => {
      const time = post.timestamp ? new Date(post.timestamp).getTime() : Number.NaN
      return post.id === attempt.external_id && Number.isFinite(time) && time >= start
    }) : undefined
    if (!confirmed) {
      const candidates = matchRecentPost(posts, creative.caption, creative.title, attempt.started_at)
      const checks = Math.max(0, Number(payload.checks) || 0) + 1
      await pool.query(`UPDATE editorial.publication_attempts SET response=response || $2::jsonb
        WHERE id=$1::uuid`, [attempt.id, JSON.stringify({ reconcileChecks: checks, candidateCount: candidates.length, manualRequired: checks >= 3 })])
      return { result: { ok: false, publicationId, reason: 'remote_id_unconfirmed', candidateCount: candidates.length,
        reconciliationRequired: true }, events: checks < 3 ? [{ eventKey: `${request.idempotencyKey}:pending:${checks}`,
        eventType: 'publication.reconcile.pending', payload: { publicationId, checks, runId: context.runId } }] : [] }
    }
    const saved = await settlePublication(pool, { publicationId, attemptId: attempt.id, revision: creative.revision,
      generation: attempt.schedule_generation, runId: context.runId, channel, state: 'published', externalId: confirmed.id, actor: 'publication.reconcile',
      permalink: confirmed.permalink, containerId: attempt.container_id, eventKey: `${request.idempotencyKey}:publication.reconciled`,
      evidence: { source: 'publication.reconcile', externalId: confirmed.id, permalink: confirmed.permalink,
        timestamp: confirmed.timestamp, containerId: attempt.container_id } })
    return { result: { ok: saved, publicationId, externalId: confirmed.id, reconciled: saved }, events: [] }
  }
}
