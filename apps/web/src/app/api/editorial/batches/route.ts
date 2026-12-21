import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createDatabase } from '@plataforma/db'
import { requireRole } from '@/lib/permissions'
import { apiErrorResponse, invalidRequestResponse } from '@/lib/api-errors'
import { applyEditorialCommand } from '@/lib/editorial-command'

const Command = z.object({ planId: z.string().uuid(), action: z.enum(['start','pause','resume','cancel','retry','approve']) }).strict()

export async function POST(request: Request) {
  try {
    const user = await requireRole('operator')
    const input = Command.safeParse(await request.json().catch(() => null))
    if (!input.success || !user.id) return invalidRequestResponse()
    const { pool } = createDatabase(process.env.DATABASE_URL!)
    if (input.data.action === 'approve') {
      const rows = (await pool.query<{ id: string; revision: number }>(`SELECT c.id,c.revision FROM editorial.unified_creatives c
        JOIN editorial.editorial_plan_items i ON i.id=c.plan_item_id WHERE i.plan_id=$1 AND c.editorial_state='awaiting_review'`, [input.data.planId])).rows
      let approved = 0
      const blocked = []
      for (const row of rows) {
        const result = await applyEditorialCommand(pool,{ creativeId: row.id, actorId: user.id, body: { command: 'approve', expectedRevision: row.revision } })
        if (result.ok) approved++
        else blocked.push({ id: row.id, reason: result.code })
      }
      return NextResponse.json({ approved, blocked })
    }
    const result = (await pool.query<{ result: { error?: string } }>('SELECT editorial.plan_batch_command($1,$2,$3) AS result',
      [input.data.planId,input.data.action,user.id])).rows[0]!.result
    return NextResponse.json(result,{ status: result.error ? 409 : 200 })
  } catch (error) { return apiErrorResponse(error) }
}

export async function GET(request: Request) {
  try {
    await requireRole('operator')
    const url = new URL(request.url)
    const page = Math.max(1, Math.min(10000, Number(url.searchParams.get('page')) || 1))
    const { pool } = createDatabase(process.env.DATABASE_URL!)
    const rows = (await pool.query(`SELECT p.id,p.title,p.status,p.period_start,p.period_end,
      j.id AS job_id,j.status AS job_status,j.error,
      (SELECT jsonb_object_agg(s.status,s.n) FROM (SELECT i.status,count(*)::int n FROM editorial.editorial_plan_items i
        WHERE i.plan_id=p.id GROUP BY i.status) s) AS progress
      FROM editorial.editorial_plans p LEFT JOIN LATERAL (SELECT * FROM editorial.generation_jobs
        WHERE plan_id=p.id ORDER BY created_at DESC LIMIT 1) j ON true
      ORDER BY p.created_at DESC,p.id LIMIT 31 OFFSET $1`, [(page-1)*30])).rows
    return NextResponse.json({ plans: rows.slice(0,30), hasNext: rows.length > 30, page })
  } catch (error) { return apiErrorResponse(error) }
}
