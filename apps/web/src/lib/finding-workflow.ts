import { createHash, randomUUID } from 'node:crypto'
import { extractFactualPacket } from '@plataforma/shared'

interface Finding { id: string; title: string; summary: string | null; source_url: string | null; source_name: string | null; campaign_id: string | null }
interface Choice { channel: 'instagram' | 'threads'; format: string; accountId?: string | null; campaignId?: string | null; caption?: string | null; title?: string | null; actor: string; approved: boolean }
interface WorkflowClient {
  query<Row = Record<string, unknown>>(sql: string, values?: unknown[]): Promise<{ rows: Row[]; rowCount: number | null }>
}

/** Executar dentro da transação que mantém o achado bloqueado. */
export async function queueFindingWorkflow(client: WorkflowClient, finding: Finding, choice: Choice) {
  const news = (await client.query<{ content: string | null; published_at: string | Date | null; supersedes_finding_id: string | null; source_revision_reason: string | null }>(
    `SELECT n.content,n.published_at,f.supersedes_finding_id,f.source_revision_reason FROM radar_findings f LEFT JOIN news_items n ON n.id=f.news_item_id WHERE f.id=$1`, [finding.id],
  )).rows[0]
  const sourceHash = createHash('sha256').update(JSON.stringify([finding.source_url, finding.title, finding.summary, news?.content ?? null])).digest('hex')
  const existing = (await client.query<{ id: string; creative_id: string; state: string }>(
    `SELECT id,creative_id,state FROM editorial.finding_workflows WHERE finding_id=$1 AND source_hash=$2 AND state<>'superseded'`, [finding.id,sourceHash],
  )).rows[0]
  if (existing) return { workflowId: existing.id, creativeId: existing.creative_id, replay: true }
  const packet = extractFactualPacket({ title: finding.title, summary: finding.summary, body: news?.content,
    sourceUrl: finding.source_url, sourceName: finding.source_name, contentHash: sourceHash,
    publishedAt: news?.published_at ? new Date(news.published_at).toISOString() : null })
  if (news?.supersedes_finding_id && news.source_revision_reason) {
    packet.sourceRevision = { supersedesFindingId: news.supersedes_finding_id, reason: news.source_revision_reason }
    packet.requiresHumanReview = true
  }
  const prior = (await client.query<{ creative_id: string }>(`UPDATE editorial.finding_workflows SET state='superseded',
    reason='source_revision_changed',updated_at=now() WHERE finding_id=$1 AND state<>'superseded' RETURNING creative_id`, [finding.id])).rows
  for (const row of prior) {
    await client.query(`UPDATE editorial.unified_creatives SET editorial_state='blocked',status='blocked',
      blocked_reason='source_revision_changed',schedule_generation=NULL,approved_revision=NULL,approved_by=NULL,updated_at=now()
      WHERE id=$1 AND editorial_state NOT IN ('published','dispatching','uncertain_result')`, [row.creative_id])
  }
  const opportunityId = randomUUID(), contentId = randomUUID(), creativeId = randomUUID(), workflowId = randomUUID()
  const references = finding.source_url && /^https:\/\//u.test(finding.source_url)
    ? [{ label: finding.source_name ?? 'Fonte', url: finding.source_url }] : []
  const title = choice.title ?? finding.title
  const caption = choice.caption ?? finding.summary ?? finding.title
  const campaignId = choice.campaignId ?? finding.campaign_id
  await client.query(`INSERT INTO content_opportunities(id,campaign_id,thesis,angle,hook,evidence,status,source_references)
    VALUES($1,$2,$3,$4,$4,$5::jsonb,$6,$7::jsonb)`, [opportunityId,campaignId,title,caption,
    JSON.stringify({ radar_finding_id: finding.id, source_hash: sourceHash }),choice.approved ? 'approved' : 'review',JSON.stringify(references)])
  await client.query(`INSERT INTO editorial.content_items(id,campaign_id,opportunity_id,hook,angle,brand_voice_version,status,origin,format,copy_data)
    VALUES($1,$2,$3,$4,$5,'editorial-v1','approved','automation',$6,$7::jsonb)`,
    [contentId,campaignId,opportunityId,title,caption,choice.format,JSON.stringify({ caption, factualPacket: packet })])
  await client.query(`INSERT INTO editorial.unified_creatives(id,content_item_id,content_opportunity_id,finding_id,campaign_id,
    title,caption,channel,format,account_id,status,editorial_state,revision,origin,copy_data,payload)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'draft','awaiting_facts',1,'radar',$11::jsonb,$11::jsonb)`,
    [creativeId,contentId,opportunityId,finding.id,campaignId,title,caption,choice.channel,choice.format,choice.accountId ?? null,
      JSON.stringify({ caption, sourceHash, workflowId })])
  await client.query(`INSERT INTO editorial.finding_workflows(id,finding_id,source_hash,opportunity_id,content_item_id,creative_id,factual_packet,state)
    VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,'queued')`, [workflowId,finding.id,sourceHash,opportunityId,contentId,creativeId,JSON.stringify(packet)])
  await client.query(`INSERT INTO editorial.task_runs(task_name,idempotency_key,payload,status,available_at,priority,lane,max_attempts,item_id)
    VALUES('slot.compose',$1,$2::jsonb,'accepted',now(),40,'heavy',3,$3) ON CONFLICT(idempotency_key) DO NOTHING`,
    [`slot.compose:workflow:${workflowId}`,JSON.stringify({ findingId: finding.id, workflowId, channel: choice.channel }),creativeId])
  await client.query(`INSERT INTO editorial.editorial_state_transitions(creative_id,from_state,to_state,command,actor_id,revision,metadata)
    VALUES($1,NULL,'awaiting_facts','decide_pauta',$2,1,$3::jsonb)`, [creativeId,choice.actor,JSON.stringify({ workflowId,sourceHash })])
  return { workflowId, creativeId, replay: false }
}
