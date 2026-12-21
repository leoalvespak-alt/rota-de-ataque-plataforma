import type { Pool } from 'pg'
import type { TaskHandler } from '@plataforma/task-runtime'

export function createInboxReplyTaskHandler(pool: Pool, requester: typeof fetch = fetch): TaskHandler {
  return async request => {
    const { eventId, version } = request.payload as { eventId?: string; version?: number }
    if (!eventId || !Number.isInteger(version)) throw new Error('invalid_inbox_reply')
    const row = (await pool.query<{ sender_external_id: string; account_external_id: string; reply_draft: string }>(
      `UPDATE editorial.social_inbox_events SET reply_state='sending',reply_updated_at=now(),updated_at=now()
       WHERE id=$1 AND operator_version=$2 AND reply_state='queued' AND event_kind='direct_message'
         AND redacted_at IS NULL AND sender_external_id IS NOT NULL AND reply_draft IS NOT NULL
         AND provider_event_at <= now() AND provider_event_at > now()-interval '24 hours'
       RETURNING sender_external_id,account_external_id,reply_draft`, [eventId,version],
    )).rows[0]
    if (!row) {
      await pool.query(`UPDATE editorial.social_inbox_events SET reply_state='uncertain',reply_updated_at=now()
        WHERE id=$1 AND operator_version=$2 AND reply_state='sending'`, [eventId,version])
      return { result: { skipped: true, reason: 'not_queued_or_window_expired' } }
    }
    const account = process.env.META_INSTAGRAM_ACCOUNT_ID
    const token = process.env.META_INSTAGRAM_ACCESS_TOKEN
    const valid = account && token && process.env.META_INBOX_REPLIES_ENABLED === 'true' && account === row.account_external_id &&
      (await pool.query(`SELECT id FROM public.accounts WHERE meta_ig_user_id=$1 AND role='actor' AND status='HEALTHY'`, [account])).rowCount === 1
    let state = 'failed', externalId: string | null = null
    if (valid) {
      try {
        const response = await requester(`https://graph.instagram.com/${process.env.META_API_VERSION ?? 'v26.0'}/${encodeURIComponent(account)}/messages`, {
          method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
          body: JSON.stringify({ recipient: { id: row.sender_external_id }, message: { text: row.reply_draft } }),
          signal: AbortSignal.timeout(15000),
        })
        const result = await response.json().catch(() => ({})) as { message_id?: string }
        externalId = result.message_id ?? null
        state = response.ok && externalId ? 'sent' : response.status >= 500 || response.ok || response.status === 429 ? 'uncertain' : 'failed'
      } catch { state = 'uncertain' }
    }
    await pool.query(`UPDATE editorial.social_inbox_events SET reply_state=$3,reply_external_id=$4,
      status=CASE WHEN $3='sent' THEN 'resolved' ELSE status END,reply_updated_at=now(),updated_at=now()
      WHERE id=$1 AND operator_version=$2 AND reply_state='sending'`, [eventId,version,state,externalId])
    return { result: { eventId, state, externalId } }
  }
}
