import { randomUUID } from 'node:crypto'
import type { Pool } from 'pg'
import { projectDocumentSchema, type ProjectDocument } from '@/domain/documents'

type BridgeData = { revision?: number; hook?: string; topic?: string; thesis?: string; copy?: string; cta?: string | null; format?: string; template_recommendation?: string | null; slide_structure?: Array<Record<string, unknown>> }

export function makeEditorialProject(id: string, payload: BridgeData): ProjectDocument {
  const now = Date.now()
  const slides = payload.slide_structure?.length ? payload.slide_structure : [{ title: payload.hook, body: payload.copy }]
  const kind = payload.format?.includes('story') ? 'story' : slides.length > 1 ? 'carousel' : 'post'
  const templateId = payload.template_recommendation || (kind === 'story' ? 'st-headline' : kind === 'carousel' ? 'cr-cover' : 'fd-headline')
  return projectDocumentSchema.parse({
    id, schemaVersion: 1, name: payload.topic || payload.thesis || 'Pauta editorial', editorialCaption: payload.copy || '', createdAt: now, updatedAt: now, preferences: {},
    campaigns: [{ id: randomUUID(), name: payload.topic || 'Pauta editorial', status: 'draft', linkedComponents: [], featurePreferences: {},
      artifacts: [{ id: randomUUID(), kind, cards: slides.map(slide => ({
        id: randomUUID(), templateId, darkMode: false,
        elements: { eyebrow: payload.topic || '', title: typeof slide.title === 'string' ? slide.title : payload.hook || '',
          subtitle: typeof slide.body === 'string' ? slide.body : '', body: payload.copy || '', cta: payload.cta || '' },
        decor: { texture: { type: 'none', opacity: 0 }, watermark: { visible: false, text: '', position: 'bottom-right', opacity: 1 }, bgLibraryId: 'none' },
      })) }],
    }],
  })
}

export async function openEditorialProject(pool: Pool, deliveryId: string, actor: string) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const delivery = (await client.query<{ payload: BridgeData; revision: number }>(`SELECT d.payload,COALESCE(c.revision,1) AS revision
      FROM public.creative_bridge_deliveries d JOIN editorial.unified_creatives c ON c.id=d.variant_id
      WHERE d.id=$1::uuid FOR UPDATE OF d`, [deliveryId])).rows[0]
    if (!delivery || delivery.payload.revision !== Number(delivery.revision)) {
      await client.query('ROLLBACK'); return { error: 'delivery_revision_conflict' } as const
    }
    let project = (await client.query<{ id: string; document: ProjectDocument; document_version: number; editorial_revision: number; owner_id: string | null }>(
      `SELECT id,document,document_version,editorial_revision,owner_id FROM design.editorial_projects WHERE delivery_id=$1::uuid FOR UPDATE`, [deliveryId],
    )).rows[0]
    if (project?.owner_id && project.owner_id !== actor) {
      await client.query('ROLLBACK'); return { error: 'project_owner_conflict' } as const
    }
    if (project && !project.owner_id) {
      await client.query(`UPDATE design.editorial_projects SET owner_id=$2,updated_by=$2 WHERE id=$1`, [project.id, actor])
    }
    if (!project) {
      const id = randomUUID()
      const document = makeEditorialProject(id, delivery.payload)
      project = (await client.query<{ id: string; document: ProjectDocument; document_version: number; editorial_revision: number; owner_id: string | null }>(
        `INSERT INTO design.editorial_projects(id,delivery_id,editorial_revision,document,updated_by,owner_id)
         VALUES($1,$2,$3,$4::jsonb,$5,$5) RETURNING id,document,document_version,editorial_revision,owner_id`,
        [id, deliveryId, delivery.revision, JSON.stringify(document), actor],
      )).rows[0]!
      await client.query(`INSERT INTO design.editorial_project_versions(project_id,document_version,editorial_revision,document,updated_by)
        VALUES($1,1,$2,$3::jsonb,$4)`, [id, delivery.revision, JSON.stringify(document), actor])
      await client.query(`UPDATE public.creative_bridge_deliveries SET payload=payload || jsonb_build_object('design_project_id',$2::text),updated_at=now() WHERE id=$1`, [deliveryId,id])
    }
    await client.query('COMMIT')
    return { project } as const
  } catch (error) { await client.query('ROLLBACK').catch(() => undefined); throw error }
  finally { client.release() }
}

export async function saveEditorialProject(pool: Pool, id: string, expectedVersion: number, revision: number, document: ProjectDocument, actor: string) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const saved = (await client.query<{ document_version: number }>(`UPDATE design.editorial_projects p
      SET document=$4::jsonb,document_version=document_version+1,updated_by=$5,updated_at=now()
      FROM public.creative_bridge_deliveries d JOIN editorial.unified_creatives c ON c.id=d.variant_id
      WHERE p.id=$1::uuid AND p.document_version=$2 AND p.editorial_revision=$3 AND p.owner_id=$5
        AND d.id=p.delivery_id AND COALESCE(c.revision,1)=$3 RETURNING p.document_version`,
      [id, expectedVersion, revision, JSON.stringify(document), actor])).rows[0]
    if (!saved) { await client.query('ROLLBACK'); return null }
    await client.query(`INSERT INTO design.editorial_project_versions(project_id,document_version,editorial_revision,document,updated_by)
      VALUES($1,$2,$3,$4::jsonb,$5)`, [id,saved.document_version,revision,JSON.stringify(document),actor])
    await client.query('COMMIT'); return saved.document_version
  } catch (error) { await client.query('ROLLBACK').catch(() => undefined); throw error }
  finally { client.release() }
}
