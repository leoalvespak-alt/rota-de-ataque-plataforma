import pg from 'pg'

const sourceDesignUrl = process.env.SOURCE_DESIGN_DATABASE_URL
const targetProspectorUrl = process.env.TARGET_PROSPECTOR_DATABASE_URL ?? process.env.DATABASE_URL
const apply = process.argv.includes('--apply')

if (!sourceDesignUrl || !targetProspectorUrl) {
  throw new Error('SOURCE_DESIGN_DATABASE_URL e TARGET_PROSPECTOR_DATABASE_URL (ou DATABASE_URL) são obrigatórios.')
}

const sourceClient = new pg.Client({ connectionString: sourceDesignUrl })
const targetClient = new pg.Client({ connectionString: targetProspectorUrl })

function quoteIdent(value) {
  return `"${value.replaceAll('"', '""')}"`
}

async function getColumns(client, schema, table) {
  const res = await client.query(
    `SELECT column_name
       FROM information_schema.columns
      WHERE table_schema = $1 AND table_name = $2
      ORDER BY ordinal_position`,
    [schema, table],
  )
  return res.rows.map((r) => r.column_name)
}

async function checkCompatibilityViews(client) {
  const views = [
    ['public', 'theses'],
    ['public', 'unified_creatives'],
    ['public', 'scheduled_publications_compat'],
    ['public', 'content_items_compat'],
  ]
  const results = []
  for (const [schema, name] of views) {
    const res = await client.query(
      `SELECT c.relkind::text AS relkind
         FROM pg_class c
         JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = $1 AND c.relname = $2`,
      [schema, name],
    )
    results.push({ relation: `${schema}.${name}`, relkind: res.rows[0]?.relkind ?? null })
  }
  return results
}

async function checkServiceGrants(client) {
  const checks = [
    ['prospector_app', 'editorial', 'unified_creatives', ['SELECT', 'INSERT', 'UPDATE']],
    ['prospector_app', 'editorial', 'theses', ['SELECT', 'INSERT', 'UPDATE']],
    ['prospector_app', 'design', 'creative_projects', ['SELECT', 'INSERT', 'UPDATE']],
    ['prospector_app', 'design', 'ai_token_logs', ['SELECT', 'INSERT']],
    ['prospector_reader', 'editorial', 'unified_creatives', ['SELECT']],
    ['prospector_reader', 'editorial', 'theses', ['SELECT']],
  ]
  const missing = []
  for (const [role, schema, table, privileges] of checks) {
    const qualified = `${quoteIdent(schema)}.${quoteIdent(table)}`
    for (const priv of privileges) {
      const res = await client.query(
        'SELECT has_table_privilege($1, $2, $3) AS granted',
        [role, qualified, priv],
      )
      if (res.rows[0]?.granted !== true) {
        missing.push({ role, relation: `${schema}.${table}`, privilege: priv })
      }
    }
  }
  return missing
}

async function main() {
  await Promise.all([sourceClient.connect(), targetClient.connect()])
  try {
    const [srcDbRes, tgtDbRes] = await Promise.all([
      sourceClient.query('SELECT current_database() AS db'),
      targetClient.query('SELECT current_database() AS db'),
    ])
    const sourceDatabase = srcDbRes.rows[0]?.db
    const targetDatabase = tgtDbRes.rows[0]?.db
    if (!sourceDatabase || !targetDatabase || sourceDatabase === targetDatabase) {
      throw new Error('Origem e destino devem ser databases distintos.')
    }

    const migrationRes = await targetClient.query(
      "SELECT version FROM public.schema_migrations WHERE version IN ('0048_unified_editorial_cutover', '0057_pauta_registry', '0058_editorial_state_machine') ORDER BY version",
    )
    const designMarkerRes = await targetClient.query(
      "SELECT version, copied_tables FROM design.design_data_migrations WHERE version = 'design-data-2026-09-27-v1'",
    )

    const summary = {}
    const conflicts = []
    const reconciliations = []

    // 1. Editorial theses (rota_design.public.editorial_theses -> prospector.editorial.theses)
    const srcTheses = (await sourceClient.query('SELECT id, slug, title FROM public.editorial_theses ORDER BY id')).rows
    const tgtTheses = (await targetClient.query('SELECT id, design_thesis_id, design_slug, slug, title FROM editorial.theses')).rows
    const tgtThesesByDesignId = new Map(tgtTheses.filter((r) => r.design_thesis_id).map((r) => [r.design_thesis_id, r]))
    let thesesMatched = 0
    const thesesMissing = []
    for (const row of srcTheses) {
      const match = tgtThesesByDesignId.get(row.id)
      if (!match) {
        thesesMissing.push({ id: row.id, slug: row.slug })
      } else if (match.title !== row.title) {
        conflicts.push({ entity: 'editorial_theses', id: row.id, reason: 'title_mismatch' })
      } else {
        thesesMatched += 1
      }
    }
    summary.editorial_theses = { sourceCount: srcTheses.length, targetCount: tgtTheses.length, matched: thesesMatched, missingInTarget: thesesMissing.length }

    // 2. Prompt templates (rota_design.public.prompt_templates -> prospector.editorial.prompt_templates)
    const srcPrompts = (await sourceClient.query('SELECT id, name, version, template FROM public.prompt_templates ORDER BY id')).rows
    const tgtPrompts = (await targetClient.query('SELECT id, name, version, template FROM editorial.prompt_templates')).rows
    const tgtPromptsById = new Map(tgtPrompts.map((r) => [r.id, r]))
    let promptsMatched = 0
    const promptsMissing = []
    for (const row of srcPrompts) {
      const match = tgtPromptsById.get(row.id)
      if (!match) promptsMissing.push({ id: row.id, name: row.name })
      else if (match.template !== row.template || match.version !== row.version) {
        conflicts.push({ entity: 'prompt_templates', id: row.id, reason: 'template_or_version_mismatch' })
      } else {
        promptsMatched += 1
      }
    }
    summary.prompt_templates = { sourceCount: srcPrompts.length, targetCount: tgtPrompts.length, matched: promptsMatched, missingInTarget: promptsMissing.length }

    // 3. Direct-copy tables in design.* and editorial.*
    const directChecks = [
      { entity: 'knowledge_documents', srcSchema: 'public', tgtSchema: 'editorial' },
      { entity: 'content_items', srcSchema: 'public', tgtSchema: 'editorial' },
      { entity: 'unified_creatives', srcSchema: 'public', tgtSchema: 'editorial' },
      { entity: 'creative_projects', srcSchema: 'public', tgtSchema: 'design' },
      { entity: 'brand_profiles', srcSchema: 'public', tgtSchema: 'design' },
      { entity: 'renders', srcSchema: 'public', tgtSchema: 'design' },
    ]
    for (const spec of directChecks) {
      const srcRows = (await sourceClient.query(`SELECT id FROM ${quoteIdent(spec.srcSchema)}.${quoteIdent(spec.entity)}`)).rows
      const tgtRows = (await targetClient.query(`SELECT id FROM ${quoteIdent(spec.tgtSchema)}.${quoteIdent(spec.entity)}`)).rows
      const tgtIds = new Set(tgtRows.map((r) => r.id))
      const missingIds = srcRows.filter((r) => !tgtIds.has(r.id)).map((r) => r.id)
      if (missingIds.length) {
        conflicts.push({ entity: spec.entity, missingIds, reason: 'unreconciled_source_rows_require_review' })
      }
      summary[spec.entity] = { sourceCount: srcRows.length, targetCount: tgtRows.length, missingInTarget: missingIds.length }
    }

    // 4. ai_token_logs (append-only telemetry, safe idempotent reconcile by id)
    const srcLogsCols = await getColumns(sourceClient, 'public', 'ai_token_logs')
    const tgtLogsCols = await getColumns(targetClient, 'design', 'ai_token_logs')
    const commonLogsCols = srcLogsCols.filter((c) => tgtLogsCols.includes(c))
    const srcLogs = (await sourceClient.query(`SELECT ${commonLogsCols.map(quoteIdent).join(', ')} FROM public.ai_token_logs ORDER BY created_at`)).rows
    const tgtLogIds = new Set((await targetClient.query('SELECT id FROM design.ai_token_logs')).rows.map((r) => r.id))
    const missingLogs = srcLogs.filter((row) => !tgtLogIds.has(row.id))
    summary.ai_token_logs = { sourceCount: srcLogs.length, targetCount: tgtLogIds.size, missingInTarget: missingLogs.length }

    let insertedLogs = 0
    if (apply && missingLogs.length > 0) {
      await targetClient.query('BEGIN')
      try {
        for (const row of missingLogs) {
          const colsSql = commonLogsCols.map(quoteIdent).join(', ')
          const valsSql = commonLogsCols.map((_, idx) => `$${idx + 1}`).join(', ')
          const res = await targetClient.query(
            `INSERT INTO design.ai_token_logs (${colsSql}) VALUES (${valsSql}) ON CONFLICT (id) DO NOTHING RETURNING id`,
            commonLogsCols.map((c) => row[c]),
          )
          if (res.rowCount) insertedLogs += res.rowCount
        }
        await targetClient.query('COMMIT')
        reconciliations.push({ entity: 'design.ai_token_logs', inserted: insertedLogs })
      } catch (error) {
        await targetClient.query('ROLLBACK').catch(() => undefined)
        throw error
      }
    }

    const views = await checkCompatibilityViews(targetClient)
    const missingGrants = await checkServiceGrants(targetClient)

    const output = {
      mode: apply ? 'apply' : 'dry_run',
      sourceDatabase,
      targetDatabase,
      targetMigrations: migrationRes.rows.map((r) => r.version),
      designTransferMarker: designMarkerRes.rows[0] ?? null,
      summary,
      conflicts,
      reconciliations,
      compatibilityViews: views,
      missingGrants,
    }
    console.log(JSON.stringify(output, null, 2))
    if (conflicts.length > 0 || missingGrants.length > 0) {
      process.exitCode = 1
    }
  } finally {
    await Promise.all([sourceClient.end().catch(() => undefined), targetClient.end().catch(() => undefined)])
  }
}

await main()
