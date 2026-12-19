import { sql } from 'drizzle-orm'
import { Hono } from 'hono'
import { db, pool } from '../db'
import { editorialTable, editorialThesesTable } from '@/db/schema-names'
import { z } from 'zod'
import { getAuthenticatedUserId } from '../auth'
import { EditorialCommandSchema, SENSITIVE_CREATIVE_STATUSES } from '@/server/editorial/lifecycle'
import { applyDesignEditorialCommand } from '@/server/editorial/apply-command'

const CreateCreativeSchema = z.object({
  title: z.string().min(1, 'Título é obrigatório'),
  caption: z.string().optional(),
  channel: z.string().min(1, 'Canal é obrigatório'),
  format: z.string().min(1, 'Formato é obrigatório'),
  status: z.enum(['draft', 'planned', 'producing', 'awaiting_review', 'needs_revision']).default('draft'),
  scheduled_for: z.string().optional().nullable(),
  thesis_id: z.string().uuid().optional().nullable(),
  origin: z.string().default('design-system'),
})

const UpdateCreativeSchema = z.object({
  title: z.string().min(1).optional(),
  caption: z.string().optional(),
  channel: z.string().min(1).optional(),
  format: z.string().min(1).optional(),
  status: z.string().optional(),
  scheduled_for: z.string().optional().nullable(),
  thesis_id: z.string().uuid().optional().nullable(),
  origin: z.string().optional(),
  expectedRevision: z.number().int().positive().optional(),
})

async function parseBody<T>(c: { req: { json: () => Promise<unknown> } }, schema: z.ZodType<T>): Promise<{ data: T } | { error: Response }> {
  try {
    const raw = await (c as Parameters<typeof parseBody>[0]).req.json()
    const result = schema.safeParse(raw)
    if (!result.success) {
      return { error: new Response(JSON.stringify({ error: result.error.issues[0]?.message ?? 'Dados inválidos' }), { status: 400, headers: { 'Content-Type': 'application/json' } }) }
    }
    return { data: result.data }
  } catch {
    return { error: new Response(JSON.stringify({ error: 'JSON inválido' }), { status: 400, headers: { 'Content-Type': 'application/json' } }) }
  }
}

export const publicationRoutes = new Hono()
  .get('/', async (c) => {
    const channel = c.req.query('channel')
    const status = c.req.query('status')
    const origin = c.req.query('origin')

    const rows = await db.execute(sql`
      SELECT
        uc.id,
        uc.title,
        uc.caption,
        uc.channel,
        uc.format,
        uc.status,
        uc.editorial_state,
        uc.revision,
        uc.approved_revision,
        uc.curation_status,
        uc.scheduled_for,
        uc.published_at,
        uc.timezone,
        uc.batch_id,
        uc.thesis_id,
        t.title AS thesis_title,
        uc.account_id,
        uc.design_project_id,
        uc.media_asset_ref,
        uc.media_manifest,
        uc.external_permalink,
        uc.blocked_reason,
        uc.approved_by,
        uc.origin
      FROM ${sql.raw(editorialTable('unified_creatives'))} uc
      LEFT JOIN ${sql.raw(editorialThesesTable())} t ON t.id = uc.thesis_id
      WHERE 1 = 1
        ${channel ? sql`AND uc.channel = ${channel}` : sql``}
        ${status ? sql`AND (uc.status = ${status} OR uc.editorial_state = ${status})` : sql``}
        ${origin ? sql`AND uc.origin = ${origin}` : sql``}
      ORDER BY uc.scheduled_for ASC NULLS LAST, uc.updated_at DESC
    `)
    return c.json(rows.rows)
  })
  .get('/batch/:batchId', async (c) => {
    const rows = await db.execute(sql`
      SELECT
        uc.id,
        uc.title,
        uc.caption,
        uc.channel,
        uc.format,
        uc.status,
        uc.editorial_state,
        uc.revision,
        uc.approved_revision,
        uc.curation_status,
        uc.scheduled_for,
        uc.published_at,
        uc.batch_id,
        uc.thesis_id,
        t.title AS thesis_title,
        uc.blocked_reason,
        uc.approved_by,
        uc.origin
      FROM ${sql.raw(editorialTable('unified_creatives'))} uc
      LEFT JOIN ${sql.raw(editorialThesesTable())} t ON t.id = uc.thesis_id
      WHERE uc.batch_id = ${c.req.param('batchId')}
      ORDER BY uc.scheduled_for ASC NULLS LAST
    `)
    return c.json(rows.rows)
  })
  .post('/', async (c) => {
    const parsed = await parseBody(c, CreateCreativeSchema)
    if ('error' in parsed) return parsed.error
    const data = parsed.data
    const editorialState = data.status === 'producing' ? 'producing' : data.status === 'awaiting_review' ? 'awaiting_review' : 'awaiting_facts'
    const row = await db.execute(sql`
      INSERT INTO ${sql.raw(editorialTable('unified_creatives'))} (
        title, caption, channel, format, status, editorial_state, revision, scheduled_for, thesis_id, origin
      ) VALUES (
        ${data.title},
        ${data.caption ?? null},
        ${data.channel},
        ${data.format},
        ${data.status},
        ${editorialState},
        1,
        ${data.scheduled_for ? sql`${data.scheduled_for}::timestamptz` : null},
        ${data.thesis_id ?? null},
        ${data.origin}
      )
      RETURNING *
    `)
    return c.json(row.rows[0], 201)
  })
  .patch('/:id', async (c) => {
    const id = c.req.param('id')
    const parsed = await parseBody(c, UpdateCreativeSchema)
    if ('error' in parsed) return parsed.error
    const data = parsed.data

    if (data.status && SENSITIVE_CREATIVE_STATUSES.has(data.status.trim().toLowerCase())) {
      return c.json({
        error: 'use_editorial_command',
        message: `O status '${data.status}' exige comando editorial dedicado em POST /api/publications/${id}/command.`,
      }, 409)
    }

    const existing = await db.execute(sql`
      SELECT id, revision, status, editorial_state, approved_revision
      FROM ${sql.raw(editorialTable('unified_creatives'))}
      WHERE id = ${id}
    `)
    const row0 = existing.rows[0] as { revision?: number; editorial_state?: string; approved_revision?: number | null } | undefined
    if (!row0) return c.json({ error: 'Criativo não encontrado' }, 404)

    const currentRevision = Number(row0.revision ?? 1)
    if (data.expectedRevision !== undefined && data.expectedRevision !== currentRevision) {
      return c.json({ error: 'revision_conflict', message: `Revisão esperada ${data.expectedRevision}, atual ${currentRevision}.` }, 409)
    }

    const copyChanged = data.title !== undefined || data.caption !== undefined || data.format !== undefined || data.channel !== undefined
    const invalidatesApproval = copyChanged && (row0.approved_revision !== null || row0.editorial_state === 'scheduled' || row0.editorial_state === 'ready_for_queue')

    const updates = []
    if (data.title !== undefined) updates.push(sql`title = ${data.title}`)
    if (data.caption !== undefined) updates.push(sql`caption = ${data.caption}`)
    if (data.channel !== undefined) updates.push(sql`channel = ${data.channel}`)
    if (data.format !== undefined) updates.push(sql`format = ${data.format}`)
    if (data.status !== undefined) updates.push(sql`status = ${data.status}`)
    if (data.scheduled_for !== undefined) updates.push(sql`scheduled_for = ${data.scheduled_for ? sql`${data.scheduled_for}::timestamptz` : sql`NULL`}`)
    if (data.thesis_id !== undefined) updates.push(sql`thesis_id = ${data.thesis_id ?? sql`NULL`}`)
    if (data.origin !== undefined) updates.push(sql`origin = ${data.origin}`)
    if (copyChanged) {
      updates.push(sql`revision = ${currentRevision + 1}`)
    }
    if (invalidatesApproval) {
      updates.push(sql`approved_by = NULL`)
      updates.push(sql`approved_revision = NULL`)
      updates.push(sql`approved_at = NULL`)
      updates.push(sql`editorial_state = 'awaiting_review'`)
      updates.push(sql`status = 'ready_for_approval'`)
    }
    updates.push(sql`updated_at = now()`)

    const joinedUpdates = sql.join(updates, sql`, `)
    const row = await db.execute(sql`
      UPDATE ${sql.raw(editorialTable('unified_creatives'))}
      SET ${joinedUpdates}
      WHERE id = ${id}
      RETURNING *
    `)
    return c.json(row.rows[0])
  })
  .post('/:id/command', async (c) => {
    const id = c.req.param('id')
    const actorId = getAuthenticatedUserId(c)
    const parsed = await parseBody(c, EditorialCommandSchema)
    if ('error' in parsed) return parsed.error
    const cmd = parsed.data

    const result = await applyDesignEditorialCommand(pool, {
      creativeId: id,
      actorId,
      command: cmd.command,
      expectedRevision: cmd.expectedRevision,
      title: cmd.title,
      caption: cmd.caption,
      channel: cmd.channel,
      format: cmd.format,
      accountId: cmd.accountId,
      scheduledFor: cmd.scheduledFor ?? null,
      timezone: cmd.timezone,
      reason: cmd.reason,
      confirmation: cmd.confirmation,
    })

    if (!result.ok) {
      return c.json(
        { error: result.code, message: result.message, currentState: result.currentState, currentRevision: result.currentRevision },
        result.status,
      )
    }

    return c.json({
      item: result.item,
      editorialState: result.editorialState,
      revision: result.revision,
      scheduledTaskKey: result.scheduledTaskKey,
    })
  })
  .delete('/:id', async (c) => {
    const id = c.req.param('id')
    const row = await db.execute(sql`
      DELETE FROM ${sql.raw(editorialTable('unified_creatives'))} WHERE id = ${id} RETURNING id
    `)
    if (row.rows.length === 0) return c.json({ error: 'Criativo não encontrado' }, 404)
    return c.json({ deleted: true, id })
  })
