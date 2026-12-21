import { createDatabase, editorialTable } from '@plataforma/db'
import { NextResponse } from 'next/server'
import { apiErrorResponse } from '@/lib/api-errors'
import { requireRole } from '@/lib/permissions'

export async function GET() {
  try {
    await requireRole('admin')
    const { pool } = createDatabase(process.env.DATABASE_URL!)
    const issues = `SELECT id, 'Falha em ' || task_name AS message, COALESCE(completed_at,created_at) AS created_at
      FROM ${editorialTable('task_runs')} WHERE status='failed' AND COALESCE(completed_at,created_at)>=now()-interval '24 hours'
      UNION ALL SELECT id, 'Publicação com resultado incerto' AS message, updated_at AS created_at
      FROM ${editorialTable('unified_creatives')} WHERE editorial_state='uncertain_result'`
    const [count, recent] = await Promise.all([
      pool.query<{ count: number }>(`SELECT count(*)::int AS count FROM (${issues}) issues`),
      pool.query<{ id: string; message: string; created_at: string }>(`SELECT id,message,created_at::text FROM (${issues}) issues ORDER BY created_at DESC LIMIT 5`),
    ])
    return NextResponse.json({ count: count.rows[0]?.count ?? 0, recent: recent.rows }, { headers: { 'cache-control': 'no-store' } })
  } catch (error) { return apiErrorResponse(error) }
}
