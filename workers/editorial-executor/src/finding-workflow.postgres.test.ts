import { randomUUID } from 'node:crypto'
import { Pool } from 'pg'
import { describe, expect, it } from 'vitest'
import { queueFindingWorkflow } from '../../../apps/web/src/lib/finding-workflow.js'
import { finishFindingWorkflow } from './finding-workflow.js'
import type { SlotDecision } from '@plataforma/shared'

const url = process.env.TEST_EDITORIAL_DATABASE_URL
describe.skipIf(!url)('editorial workflow on PostgreSQL', () => {
  it('reuses the finding and commits the project and render task once', async () => {
    const admin = new Pool({ connectionString: url })
    const pool = new Pool({ connectionString: url, options: '-c role=prospector_app' })
    const id = randomUUID()
    const finding = { id, title: 'Edital publicado para 20 vagas', summary: 'Inscrições até 12/01/2027',
      source_url: 'https://example.org/edital', source_name: 'Fonte de teste', campaign_id: null, content: null }
    try {
      await admin.query(`INSERT INTO radar_findings(id,title,summary,source_url,source_name) VALUES($1,$2,$3,$4,$5)`,
        [id,finding.title,finding.summary,finding.source_url,finding.source_name])
      const client = await pool.connect()
      let workflow: Awaited<ReturnType<typeof queueFindingWorkflow>>
      try {
        await client.query('BEGIN')
        const choice = { channel: 'instagram' as const, format: 'feed', actor: 'qa-operator', approved: false }
        workflow = await queueFindingWorkflow(client, finding, choice)
        expect((await queueFindingWorkflow(client, finding, choice)).workflowId).toBe(workflow.workflowId)
        await client.query('COMMIT')
      } catch (error) { await client.query('ROLLBACK'); throw error } finally { client.release() }
      const decision: SlotDecision = { findingId: id, contentType: 'noticia', postType: 'estatico',
        templateIds: ['fd-headline'], slides: [{ role: 'cover', title: finding.title, body: finding.summary }],
        caption: 'Edital publicado para 20 vagas.', hashtags: [], cta: 'Consulte a fonte.',
        scheduledFor: '2027-01-12T12:00:00.000Z', priority: 'P1', reviewMode: 'fila', rationale: 'Teste de contrato', matrixVersion: 'copy-matrix.v1' }
      const finished = await finishFindingWorkflow(pool, { workflowId: workflow.workflowId, finding, decision, provider: 'qa', error: null })
      expect(finished.state).toBe('ready_for_design')
      expect((await finishFindingWorkflow(pool, { workflowId: workflow.workflowId, finding, decision, provider: 'qa', error: null })).deliveryId).toBe(finished.deliveryId)
      const result = await pool.query(`SELECT p.id, p.document, t.id AS task_id FROM design.editorial_projects p
        JOIN editorial.task_runs t ON t.payload->>'projectId'=p.id::text WHERE p.delivery_id=$1`, [finished.deliveryId])
      expect(result.rows).toHaveLength(1)
      expect(result.rows[0].document.campaigns[0].artifacts[0].cards).toHaveLength(1)
      await pool.query('SELECT editorial.invalidate_finding_workflows($1,$2)', [id, 'Fonte revisada no teste'])
      const invalidated = await pool.query(`SELECT c.editorial_state, c.approved_revision, w.state
        FROM editorial.finding_workflows w JOIN editorial.unified_creatives c ON c.id=w.creative_id
        WHERE w.id=$1`, [workflow.workflowId])
      expect(invalidated.rows[0]).toMatchObject({ editorial_state: 'blocked', approved_revision: null, state: 'superseded' })
      const reopened = await pool.connect()
      try {
        await reopened.query('BEGIN')
        const next = await queueFindingWorkflow(reopened, finding, { channel: 'instagram', format: 'feed', actor: 'qa-operator', approved: false })
        expect(next.workflowId).not.toBe(workflow.workflowId)
        await reopened.query('COMMIT')
      } catch (error) { await reopened.query('ROLLBACK'); throw error } finally { reopened.release() }
    } finally { await pool.end(); await admin.end() }
  })
})
