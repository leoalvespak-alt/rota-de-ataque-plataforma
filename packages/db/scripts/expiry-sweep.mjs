#!/usr/bin/env node
// Expiração de itens vencidos: espelha a regra do handler editorial.expiry.sweep.
// Sem --apply apenas lista (dry-run). Idempotente.
import pg from 'pg'

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) throw new Error('DATABASE_URL é obrigatório.')
const args = process.argv.slice(2)
const apply = args.includes('--apply')
const graceArg = args[args.indexOf('--grace-minutes') + 1]
const grace = Number.isFinite(Number(graceArg)) && args.includes('--grace-minutes')
  ? Number(graceArg)
  : Number(process.env.PUBLICATION_SCHEDULE_GRACE_MINUTES ?? 15)
const limit = Number.isFinite(Number(args[args.indexOf('--limit') + 1])) && args.includes('--limit')
  ? Number(args[args.indexOf('--limit') + 1])
  : 200

const client = new pg.Client({ connectionString: databaseUrl })
await client.connect()
try {
  const candidates = await client.query(
    `SELECT id::text, status, COALESCE(editorial_state, 'scheduled') AS editorial_state,
            COALESCE(channel, '-') AS channel, COALESCE(account_id::text, 'no-account') AS account_id,
            scheduled_for::text
       FROM editorial.unified_creatives
      WHERE status IN ('scheduled', 'ready', 'approved')
        AND scheduled_for IS NOT NULL
        AND scheduled_for < now() - ($1::int * interval '1 minute')
        AND COALESCE(editorial_state, 'scheduled') IN ('scheduled', 'ready_for_queue')
      ORDER BY scheduled_for ASC
      LIMIT $2`,
    [grace, limit],
  )

  if (!apply) {
    console.log(JSON.stringify({
      mode: 'dry_run',
      graceMinutes: grace,
      candidateCount: candidates.rows.length,
      byStatus: candidates.rows.reduce((acc, row) => {
        const key = `${row.status}:${row.account_id === 'no-account' ? 'no-account' : 'with-account'}`
        acc[key] = (acc[key] ?? 0) + 1
        return acc
      }, {}),
      oldestScheduledFor: candidates.rows[0]?.scheduled_for ?? null,
      newestScheduledFor: candidates.rows[candidates.rows.length - 1]?.scheduled_for ?? null,
    }, null, 2))
    process.exit(0)
  }

  await client.query('BEGIN')
  const updated = await client.query(
    `WITH overdue AS (
       SELECT id, COALESCE(editorial_state, 'scheduled') AS from_state
       FROM editorial.unified_creatives
       WHERE status IN ('scheduled', 'ready', 'approved')
         AND scheduled_for IS NOT NULL
         AND scheduled_for < now() - ($1::int * interval '1 minute')
         AND COALESCE(editorial_state, 'scheduled') IN ('scheduled', 'ready_for_queue')
       ORDER BY scheduled_for ASC
       LIMIT $2
       FOR UPDATE SKIP LOCKED
     ), changed AS (
       UPDATE editorial.unified_creatives creative
       SET editorial_state = 'expired', status = 'expired',
           state_reason = 'expired_schedule', blocked_reason = 'expired_schedule',
           updated_at = now()
       FROM overdue
       WHERE creative.id = overdue.id
       RETURNING creative.id, creative.revision, overdue.from_state
     ), trail AS (
       INSERT INTO editorial.editorial_state_transitions(
         creative_id, from_state, to_state, command, actor_id, revision, reason
       )
       SELECT id, from_state, 'expired', 'expire', 'editorial.expiry.sweep', revision, 'expired_schedule'
       FROM changed
       RETURNING creative_id
     )
     SELECT creative_id::text FROM trail`,
    [grace, limit],
  )
  await client.query(
    "INSERT INTO audit_log(actor_id, action, target, after) VALUES($1, 'editorial.expiry.sweep', $2, $3::jsonb)",
    ['editorial.expiry.sweep', 'unified_creatives', JSON.stringify({ expired: updated.rows.length, source: 'cli_apply', graceMinutes: grace })],
  )
  await client.query('COMMIT')
  const remaining = await client.query(
    `SELECT count(*)::int AS overdue FROM editorial.unified_creatives
      WHERE status IN ('scheduled', 'ready', 'approved') AND scheduled_for IS NOT NULL
        AND scheduled_for < now() - ($1::int * interval '1 minute')
        AND COALESCE(editorial_state, 'scheduled') IN ('scheduled', 'ready_for_queue')`,
    [grace],
  )
  console.log(JSON.stringify({
    mode: 'apply',
    graceMinutes: grace,
    expired: updated.rows.length,
    stillOverdue: remaining.rows[0]?.overdue ?? null,
  }, null, 2))
} catch (error) {
  await client.query('ROLLBACK').catch(() => undefined)
  throw error
} finally {
  await client.end()
}
