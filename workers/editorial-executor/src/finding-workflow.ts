import { createHash, randomUUID } from 'node:crypto'
import type { Pool } from 'pg'
import { FactualPacketSchema, makeEditorialProjectDocument, type SlotDecision } from '@plataforma/shared'
import type { SlotTrace } from '@plataforma/worker-content-item-orchestrator'

export interface WorkflowFinding { id: string; title: string; summary: string | null; source_url: string | null; source_name: string | null; content: string | null }

export function findingSourceHash(f: WorkflowFinding): string {
  return createHash('sha256').update(JSON.stringify([f.source_url,f.title,f.summary,f.content])).digest('hex')
}

export async function finishFindingWorkflow(pool: Pool, input: {
  workflowId: string; finding: WorkflowFinding; decision: SlotDecision | null; provider: string | null; error: string | null; trace?: SlotTrace | null
}) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const workflow = (await client.query<{ id: string; source_hash: string; state: string; opportunity_id: string;
      content_item_id: string; creative_id: string; delivery_id: string | null; factual_packet: unknown; campaign_id: string | null; channel: string; revision: number }>(
      `SELECT w.*,c.campaign_id,c.channel,c.revision FROM editorial.finding_workflows w
       JOIN editorial.unified_creatives c ON c.id=w.creative_id WHERE w.id=$1::uuid FOR UPDATE OF w,c`, [input.workflowId],
    )).rows[0]
    if (!workflow || workflow.state !== 'queued') {
      await client.query('ROLLBACK'); return { state: workflow?.state ?? 'missing', deliveryId: workflow?.delivery_id ?? null }
    }
    const current = (await client.query<WorkflowFinding>(`SELECT f.id,f.title,f.summary,f.source_url,f.source_name,n.content
      FROM radar_findings f LEFT JOIN news_items n ON n.id=f.news_item_id
      WHERE f.id=$1 FOR SHARE OF f`, [input.finding.id])).rows[0]
    if (!current || workflow.source_hash !== findingSourceHash(input.finding) || workflow.source_hash !== findingSourceHash(current)) {
      await client.query(`UPDATE editorial.finding_workflows SET state='superseded',reason='source_revision_changed',updated_at=now() WHERE id=$1`, [workflow.id])
      await client.query(`UPDATE editorial.unified_creatives SET editorial_state='blocked',status='blocked',blocked_reason='source_revision_changed',
        schedule_generation=NULL,approved_revision=NULL,approved_by=NULL,updated_at=now() WHERE id=$1`, [workflow.creative_id])
      await client.query('COMMIT'); return { state: 'superseded', deliveryId: null }
    }
    const packet = FactualPacketSchema.parse(workflow.factual_packet)
    const decisionId = randomUUID()
    await client.query(`INSERT INTO editorial.slot_decisions(id,finding_id,brief,decision,provider,status,error)
      VALUES($1,$2,$3::jsonb,$4::jsonb,$5,$6,$7)`, [decisionId,input.finding.id,JSON.stringify({ workflowId: workflow.id, sourceHash: workflow.source_hash, trace: input.trace ?? null }),
      input.decision ? JSON.stringify(input.decision) : null,input.provider,input.decision ? 'composed' : 'blocked',input.error])
    if (!input.decision) {
      await client.query(`UPDATE editorial.finding_workflows SET state='blocked',reason=$2,slot_decision_id=$3,updated_at=now() WHERE id=$1`, [workflow.id,input.error,decisionId])
      await client.query(`UPDATE editorial.unified_creatives SET editorial_state='blocked',status='blocked',blocked_reason=$2,updated_at=now() WHERE id=$1`, [workflow.creative_id,input.error ?? 'factual_gate_blocked'])
      await client.query('COMMIT'); return { state: 'blocked', deliveryId: null }
    }
    const d = input.decision
    const format = workflow.channel === 'threads' ? 'threads_text' : d.postType === 'story' ? 'instagram_story'
      : d.postType === 'carrossel' ? 'instagram_carousel' : 'instagram_feed'
    const template = d.postType === 'story' ? 'st-headline' : d.postType === 'carrossel' ? 'cr-cover' : 'fd-headline'
    const correlation = randomUUID(), deliveryId = randomUUID(), projectId = randomUUID()
    const payload = { schema_version: '2.0', content_item_id: workflow.content_item_id, variant_id: workflow.creative_id,
      opportunity_id: workflow.opportunity_id, campaign_id: workflow.campaign_id, thesis: input.finding.title,
      topic: input.finding.title, hook: d.slides[0]?.title ?? input.finding.title, copy: d.caption, cta: d.cta, format,
      slide_structure: d.slides, media_requirements: { width: 1080, height: format === 'instagram_story' ? 1920 : 1350, reviewRequired: true },
      template_recommendation: template, source_references: input.finding.source_url?.startsWith('https://')
        ? [{ label: input.finding.source_name ?? 'Fonte', url: input.finding.source_url }] : [], correlation_id: correlation,
      revision: workflow.revision, design_project_id: projectId }
    await client.query(`UPDATE editorial.content_items SET copy_data=$2::jsonb,format=$3,updated_at=now() WHERE id=$1`,
      [workflow.content_item_id,JSON.stringify({ caption: d.caption, slides: d.slides, factualPacket: packet, matrixVersion: d.matrixVersion }),format])
    await client.query(`UPDATE editorial.unified_creatives SET caption=$2,format=$3,cta=$4,payload=$5::jsonb,copy_data=$5::jsonb,
      editorial_state=$6,status=$7,state_reason='slot_composed',updated_at=now() WHERE id=$1`,
      [workflow.creative_id,d.caption,format,d.cta,JSON.stringify({ ...d, factualPacket: packet, generationTrace: input.trace ?? null }),
        workflow.channel === 'threads' ? 'awaiting_review' : 'producing',workflow.channel === 'threads' ? 'ready_for_approval' : 'producing'])
    await client.query(`INSERT INTO public.creative_bridge_deliveries(id,content_item_id,variant_id,schema_version,correlation_id,payload,status)
      VALUES($1,$2,$3,'2.0',$4,$5::jsonb,'created')`, [deliveryId,workflow.content_item_id,workflow.creative_id,correlation,JSON.stringify(payload)])
    const document = makeEditorialProjectDocument(projectId, payload, randomUUID)
    await client.query(`INSERT INTO design.editorial_projects(id,delivery_id,editorial_revision,document,updated_by)
      VALUES($1,$2,$3,$4::jsonb,'editorial-executor')`, [projectId,deliveryId,workflow.revision,JSON.stringify(document)])
    await client.query(`INSERT INTO design.editorial_project_versions(project_id,document_version,editorial_revision,document,updated_by)
      VALUES($1,1,$2,$3::jsonb,'editorial-executor')`, [projectId,workflow.revision,JSON.stringify(document)])
    if (workflow.channel !== 'threads') {
      await client.query(`INSERT INTO editorial.task_runs(task_name,idempotency_key,payload,status,available_at,priority,lane,max_attempts,item_id)
        VALUES('creative.render',$1,$2::jsonb,'accepted',now(),35,'heavy',3,$3) ON CONFLICT(idempotency_key) DO NOTHING`,
      [`creative.render:${workflow.creative_id}:${workflow.revision}`,JSON.stringify({ creativeId: workflow.creative_id,
        deliveryId, projectId, revision: workflow.revision }),workflow.creative_id])
    }
    await client.query(`UPDATE editorial.finding_workflows SET state='ready_for_design',slot_decision_id=$2,delivery_id=$3,reason=NULL,updated_at=now() WHERE id=$1`,
      [workflow.id,decisionId,deliveryId])
    await client.query('COMMIT'); return { state: 'ready_for_design', deliveryId }
  } catch (error) { await client.query('ROLLBACK').catch(() => undefined); throw error }
  finally { client.release() }
}
