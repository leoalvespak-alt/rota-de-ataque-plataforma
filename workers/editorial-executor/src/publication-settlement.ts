import type { Pool } from 'pg'

export interface PublicationSettlement {
  publicationId: string
  attemptId: string
  revision: number
  generation: string
  runId: string
  eventKey: string
  channel: string
  state: 'published' | 'uncertain_result' | 'failed'
  externalId?: string | null
  containerId?: string | null
  permalink?: string | null
  error?: string | null
  evidence: Record<string, unknown>
  actor?: 'publication.due' | 'publication.reconcile'
}

/** Persiste tentativa, estado, trilha e evento na mesma instrução. */
export async function settlePublication(pool: Pool, input: PublicationSettlement): Promise<boolean> {
  const command = input.state === 'published' ? 'confirm_published' : input.state === 'failed' ? 'mark_failed' : 'mark_uncertain'
  const result = await pool.query<{ id: string }>(`
    WITH eligible AS (
      SELECT c.id, c.revision, c.editorial_state FROM editorial.unified_creatives c
      JOIN editorial.publication_attempts a ON a.creative_id=c.id AND a.id=$2::uuid
      WHERE c.id=$1::uuid AND c.revision=$3 AND c.schedule_generation=$4::uuid
        AND c.editorial_state IN ('dispatching','uncertain_result')
        AND a.revision=c.revision AND a.schedule_generation=c.schedule_generation
        AND a.state IN ('started','container_created','uncertain') FOR UPDATE OF c,a
    ), attempt AS (
      UPDATE editorial.publication_attempts a SET state=$5, external_id=COALESCE($6,a.external_id),
        container_id=COALESCE($7,a.container_id), permalink=COALESCE($8,a.permalink), error=$9, settled_at=now(),
        response=a.response || $10::jsonb
      FROM eligible e WHERE a.id=$2::uuid RETURNING a.creative_id
    ), creative AS (
      UPDATE editorial.unified_creatives c SET editorial_state=$11, status=$11,
        external_id=COALESCE($6,c.external_id), external_permalink=COALESCE($8,c.external_permalink),
        ig_media_id=CASE WHEN $12='instagram' AND $6 IS NOT NULL THEN $6 ELSE c.ig_media_id END,
        published_at=CASE WHEN $11='published' THEN COALESCE(c.published_at,now()) ELSE c.published_at END,
        published_evidence=CASE WHEN $11='published' THEN $10::jsonb ELSE c.published_evidence END,
        state_reason=$13, blocked_reason=CASE WHEN $11='published' THEN NULL ELSE $9 END, updated_at=now()
      FROM attempt a, eligible e WHERE c.id=a.creative_id AND e.id=c.id RETURNING c.id,c.revision,e.editorial_state AS previous_state
    ), trail AS (
      INSERT INTO editorial.editorial_state_transitions(creative_id,from_state,to_state,command,actor_id,revision,reason,metadata)
      SELECT id,previous_state,$11,$14,$19,revision,$13,$10::jsonb FROM creative RETURNING creative_id
    ), audit AS (
      INSERT INTO audit_log(actor_id,action,target,after)
      SELECT $19,'publication.' || $11,id::text,$10::jsonb FROM creative RETURNING target
    ), event AS (
      INSERT INTO editorial.task_outbox(run_id,event_key,event_type,payload)
      SELECT $15::uuid,$16,'publication.' || $17,$18::jsonb FROM creative
      ON CONFLICT(event_key) DO NOTHING RETURNING id
    ) SELECT id FROM creative`, [input.publicationId, input.attemptId, input.revision, input.generation,
    input.state === 'uncertain_result' ? 'uncertain' : input.state, input.externalId ?? null, input.containerId ?? null,
    input.permalink ?? null, input.error ?? null, JSON.stringify(input.evidence), input.state, input.channel,
    input.error ?? 'remote_receipt', command, input.runId, input.eventKey,
    input.state === 'uncertain_result' ? 'uncertain' : input.state,
    JSON.stringify({ runId: input.runId, publicationId: input.publicationId, channel: input.channel, ...input.evidence }), input.actor ?? 'publication.due'])
  return Boolean(result.rows[0])
}
