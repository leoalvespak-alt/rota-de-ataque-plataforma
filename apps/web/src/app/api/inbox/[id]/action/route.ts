import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createDatabase } from '@plataforma/db'
import { requireRole } from '@/lib/permissions'
import { apiErrorResponse, invalidRequestResponse } from '@/lib/api-errors'

const Body = z.object({ version: z.number().int().nonnegative(),
  action: z.enum(['triage','assign','note','draft','resolve','discard','send']),
  text: z.string().trim().max(2000).optional(), assignee: z.string().trim().max(120).optional(),
}).strict()

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireRole('operator')
    const id = z.string().uuid().safeParse((await params).id)
    const body = Body.safeParse(await request.json().catch(() => null))
    if (!id.success || !body.success) return invalidRequestResponse()
    const b = body.data, actor = user.id
    if (!actor) return NextResponse.json({ error: 'actor_required' }, { status: 403 })
    if (['note','draft'].includes(b.action) && !b.text) return invalidRequestResponse()
    if (b.action === 'send' && process.env.META_INBOX_REPLIES_ENABLED !== 'true')
      return NextResponse.json({ error: 'reply_permission_unverified' }, { status: 409 })
    const { pool } = createDatabase(process.env.DATABASE_URL!)
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      const e = (await client.query<{ operator_version: number; redacted_at: Date | null; event_kind: string;
        provider_event_at: Date | null; sender_external_id: string | null; reply_draft: string | null; reply_state: string | null }>(
        'SELECT * FROM editorial.social_inbox_events WHERE id=$1 FOR UPDATE', [id.data],
      )).rows[0]
      if (!e || e.redacted_at || e.operator_version !== b.version || ['queued','sending','uncertain'].includes(e.reply_state ?? '')) {
        await client.query('ROLLBACK'); return NextResponse.json({ error: 'inbox_conflict' }, { status: 409 })
      }
      if (b.action === 'send' && (e.reply_state === 'sent' || e.event_kind !== 'direct_message' || !e.sender_external_id ||
          !e.reply_draft || !e.provider_event_at || Date.now() - e.provider_event_at.getTime() >= 86400000 ||
          e.provider_event_at.getTime() > Date.now())) {
        await client.query('ROLLBACK'); return NextResponse.json({ error: 'reply_window_or_draft_invalid' }, { status: 409 })
      }
      const updated = (await client.query<{ operator_version: number }>(`UPDATE editorial.social_inbox_events SET
        operator_version=operator_version+1,updated_at=now(),
        status=CASE WHEN $2='triage' THEN 'triaged' WHEN $2 IN ('resolve','discard') THEN 'resolved' ELSE status END,
        operator_id=CASE WHEN $2='assign' THEN $3 ELSE operator_id END,
        operator_notes=CASE WHEN $2='note' THEN operator_notes || jsonb_build_array(jsonb_build_object('actor',$4::text,'text',$5::text,'at',now())) ELSE operator_notes END,
        reply_draft=CASE WHEN $2='draft' THEN $5 ELSE reply_draft END,
        resolution=CASE WHEN $2 IN ('resolve','discard') THEN $2 ELSE resolution END,
        reply_state=CASE WHEN $2='send' THEN 'queued' ELSE reply_state END,
        reply_requested_by=CASE WHEN $2='send' THEN $4 ELSE reply_requested_by END
        WHERE id=$1 RETURNING operator_version`, [id.data,b.action,b.assignee ?? actor,actor,b.text ?? null])).rows[0]!
      if (b.action === 'send') {
        await client.query(`INSERT INTO editorial.task_runs(task_name,idempotency_key,payload,status,lane,priority,max_attempts,item_id)
          VALUES('inbox.reply',$1,$2::jsonb,'accepted','inbound',90,3,$3) ON CONFLICT(idempotency_key) DO NOTHING`,
        [`inbox.reply:${id.data}:${updated.operator_version}`,JSON.stringify({ eventId: id.data, version: updated.operator_version }),id.data])
      }
      await client.query(`INSERT INTO audit_log(actor_id,action,target,after) VALUES($1,$2,$3,$4::jsonb)`,
        [actor,`inbox.${b.action}`,id.data,JSON.stringify({ version: updated.operator_version })])
      await client.query('COMMIT')
      return NextResponse.json({ ok: true, version: updated.operator_version })
    } catch (error) { await client.query('ROLLBACK').catch(() => undefined); throw error }
    finally { client.release() }
  } catch (error) { return apiErrorResponse(error) }
}
