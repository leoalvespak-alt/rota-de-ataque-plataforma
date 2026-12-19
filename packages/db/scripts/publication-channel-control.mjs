#!/usr/bin/env node
// Gate de publicação: habilita ou desabilita um canal/conta em editorial.publication_channel_controls.
// Sem --apply o comando é apenas leitura (dry-run). Nunca imprime credenciais.
import pg from 'pg'

const databaseUrl = process.env.DATABASE_URL
if (!databaseUrl) throw new Error('DATABASE_URL é obrigatório.')

const args = process.argv.slice(2)
const flag = (name) => {
  const index = args.indexOf(name)
  return index >= 0 ? args[index + 1] : undefined
}
const apply = args.includes('--apply')
const enable = args.includes('--enable')
const disable = args.includes('--disable')
const channel = flag('--channel')?.trim().toLowerCase()
const accountId = (flag('--account') ?? '00000000-0000-0000-0000-000000000000').trim()
const actor = (flag('--actor') ?? 'operator-cli').trim()
const reason = (flag('--reason') ?? '').trim()

if (!channel) throw new Error('Informe --channel <instagram|threads>.')
if (!enable && !disable) throw new Error('Informe --enable ou --disable.')
if (enable && disable) throw new Error('Use apenas --enable ou --disable.')
if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu.test(accountId)) throw new Error('--account deve ser UUID (use o UUID nulo para o escopo do canal).')
if (enable && reason.length < 8) throw new Error('Habilitar canal exige --reason com a evidência do teste.')

const client = new pg.Client({ connectionString: databaseUrl })
await client.connect()
try {
  const before = await client.query(
    'SELECT channel, account_id::text, enabled, reason, updated_by, updated_at FROM editorial.publication_channel_controls WHERE channel=$1 AND account_id=$2::uuid',
    [channel, accountId],
  )
  const target = enable
  if (!apply) {
    console.log(JSON.stringify({
      mode: 'dry_run',
      channel,
      accountId,
      before: before.rows[0] ?? null,
      wouldSet: { enabled: target, reason: reason || null, updated_by: actor },
    }, null, 2))
  } else {
    await client.query('BEGIN')
    await client.query(
      `INSERT INTO editorial.publication_channel_controls(channel, account_id, enabled, reason, updated_by, updated_at)
       VALUES($1, $2::uuid, $3, $4, $5, now())
       ON CONFLICT (channel, account_id) DO UPDATE
         SET enabled = EXCLUDED.enabled, reason = EXCLUDED.reason,
             updated_by = EXCLUDED.updated_by, updated_at = now()`,
      [channel, accountId, target, reason || null, actor],
    )
    await client.query(
      "INSERT INTO audit_log(actor_id, action, target, before, after) VALUES($1, $2, $3, $4::jsonb, $5::jsonb)",
      [actor, target ? 'publication_channel.enable' : 'publication_channel.disable', channel,
        JSON.stringify(before.rows[0] ?? null), JSON.stringify({ enabled: target, reason: reason || null, accountId })],
    )
    await client.query('COMMIT')
    const after = await client.query(
      'SELECT channel, account_id::text, enabled, reason, updated_by, updated_at FROM editorial.publication_channel_controls WHERE channel=$1 AND account_id=$2::uuid',
      [channel, accountId],
    )
    console.log(JSON.stringify({ mode: 'apply', channel, accountId, before: before.rows[0] ?? null, after: after.rows[0] ?? null }, null, 2))
  }
} finally {
  await client.end()
}
