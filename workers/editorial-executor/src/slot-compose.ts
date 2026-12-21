import type { Pool } from 'pg'
import type { TaskHandler } from '@plataforma/task-runtime'
import { extractFactualPacket, FactualPacketSchema, type SlotBrief } from '@plataforma/shared'
import { finishFindingWorkflow } from './finding-workflow.js'
import { workflowKnowledge } from './knowledge-context.js'
import { composeSlotDecision, loadSlotLlmConfig } from '@plataforma/worker-content-item-orchestrator'
import { pilotLimits } from './pilot-limits.js'

interface FindingRow {
  id: string
  title: string
  summary: string | null
  source_url: string | null
  source_name: string | null
  categoria: string
  estado: string | null
  relevance_score: number
  confidence: number
  factuality_score: number
  content: string | null
  published_at?: string | null
  banca?: string | null
}

export function createSlotComposeTaskHandler(pool: Pool): TaskHandler {
  return async (request, context) => {
    const payload = request.payload as { findingId?: string; workflowId?: string; channel?: 'instagram' | 'threads' }
    if (!payload.findingId) throw new Error('slot.compose requires findingId')
    const rows = await pool.query<FindingRow>(
      `SELECT f.id, f.title, f.summary, f.source_url, f.source_name, f.categoria, f.estado,
              f.relevance_score, f.confidence, f.factuality_score, ni.content,
              ni.published_at, f.banca
       FROM radar_findings f LEFT JOIN news_items ni ON ni.id = f.news_item_id
       WHERE f.id = $1::uuid`,
      [payload.findingId],
    )
    const finding = rows.rows[0]
    if (!finding) throw new Error(`Radar finding ${payload.findingId} was not found`)
    const workflow = payload.workflowId ? (await pool.query<{ state: string; factual_packet: unknown; finding_id: string }>(
      `SELECT state,factual_packet,finding_id FROM editorial.finding_workflows WHERE id=$1::uuid`, [payload.workflowId],
    )).rows[0] : null
    if (payload.workflowId && (!workflow || workflow.finding_id !== finding.id)) throw new Error('workflow_finding_mismatch')
    if (workflow && workflow.state !== 'queued') return { result: { ok: workflow.state === 'ready_for_design', state: workflow.state } }
    const brief: SlotBrief = {
      findingId: finding.id,
      title: finding.title,
      summary: finding.summary,
      content: finding.content,
      sourceUrl: finding.source_url,
      sourceName: finding.source_name,
      categoria: finding.categoria,
      estado: finding.estado,
      relevanceScore: Number(finding.relevance_score),
      confidence: Number(finding.confidence),
      factualityScore: Number(finding.factuality_score),
      jevPreserved: null,
      channel: payload.channel ?? 'instagram',
    }
    // Pacote factual derivado do próprio achado: alimenta o prompt e é o gate da copy.
    const factualPacket = workflow ? FactualPacketSchema.parse(workflow.factual_packet) : extractFactualPacket({
      title: finding.title,
      summary: finding.summary,
      body: finding.content,
      sourceUrl: finding.source_url,
      sourceName: finding.source_name,
      publishedAt: finding.published_at ?? null,
      hintUf: finding.estado,
      hintBanca: finding.banca ?? null,
    })

    const knowledge = payload.workflowId ? await workflowKnowledge(pool, payload.workflowId, finding.title) : []
    const config = loadSlotLlmConfig()
    if (config) config.maxTokens = Math.min(config.maxTokens, pilotLimits().newsOutputTokens)
    const composed = await composeSlotDecision(brief, { signal: context.signal, factualPacket, knowledge, config })
    if (payload.workflowId) {
      if (!composed.ok && !composed.blocked) throw new Error(`slot.compose failed: ${composed.error ?? 'unknown'}`)
      const result = await finishFindingWorkflow(pool, { workflowId: payload.workflowId, finding,
        decision: composed.ok ? composed.decision ?? null : null, provider: composed.provider ?? null,
        error: composed.ok ? null : [composed.error ?? 'factual_gate_blocked', ...(composed.issues ?? [])].join(':'),
        trace: composed.trace ?? null })
      return { result: { ok: result.state === 'ready_for_design', ...result }, events: [{
        eventKey: `${request.idempotencyKey}:${result.state}`, eventType: result.state === 'ready_for_design' ? 'slot.compose.completed' : 'slot.compose.blocked',
        payload: { workflowId: payload.workflowId, findingId: finding.id, ...result },
      }] }
    }
    await pool.query(
      `INSERT INTO editorial.slot_decisions(finding_id,brief,decision,provider,status,error)
       VALUES($1::uuid,$2::jsonb,$3::jsonb,$4,$5,$6)`,
      [
        finding.id,
        JSON.stringify(brief),
        composed.decision ? JSON.stringify(composed.decision) : null,
        composed.provider ?? null,
        composed.ok ? 'composed' : composed.blocked ? 'blocked' : 'failed',
        composed.ok ? null : [composed.error ?? 'unknown', ...(composed.issues ?? [])].join(':'),
      ],
    )
    if (composed.blocked) {
      // Bloqueio factual não é falha de provedor: a pauta fica para triagem com o motivo.
      console.warn(JSON.stringify({
        event: 'slot.compose.blocked', idempotencyKey: request.idempotencyKey,
        runId: context.runId, findingId: finding.id, issues: composed.issues ?? [],
      }))
      return {
        result: {
          ok: false,
          findingId: finding.id,
          blocked: true,
          reason: composed.error ?? 'factual_gate_blocked',
          issues: composed.issues ?? [],
          factualPacket: {
            fase: factualPacket.fase,
            isRectification: factualPacket.isRectification,
            conflicts: factualPacket.conflicts,
            unknownFields: factualPacket.unknownFields,
            requiresHumanReview: factualPacket.requiresHumanReview,
          },
        },
        events: [{
          eventKey: `${request.idempotencyKey}:slot.compose.blocked`,
          eventType: 'slot.compose.blocked',
          payload: {
            runId: context.runId,
            findingId: finding.id,
            reason: composed.error ?? 'factual_gate_blocked',
            issues: composed.issues ?? [],
          },
        }],
      }
    }
    if (!composed.ok || !composed.decision) throw new Error(`slot.compose failed: ${composed.error ?? 'unknown'}`)
    console.info(JSON.stringify({
      event: 'slot.compose.completed', idempotencyKey: request.idempotencyKey,
      runId: context.runId, attempt: context.attempt,
      priority: composed.decision.priority, reviewMode: composed.decision.reviewMode, postType: composed.decision.postType,
    }))
    return {
      result: { ok: true, findingId: finding.id, decision: composed.decision, provider: composed.provider ?? null },
      events: [{
        eventKey: `${request.idempotencyKey}:slot.compose.completed`,
        eventType: 'slot.compose.completed',
        payload: { runId: context.runId, findingId: finding.id, decision: composed.decision },
      }],
    }
  }
}

