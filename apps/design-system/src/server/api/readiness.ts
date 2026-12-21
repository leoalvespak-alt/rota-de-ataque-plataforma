import { sql } from 'drizzle-orm'

export interface ReadinessQueryable {
  execute: (query: ReturnType<typeof sql>) => Promise<{ rows: Record<string, unknown>[] }>
}

export interface DesignReadinessResult {
  status: 'ready' | 'not_ready'
  database: string
  expectedDatabase: string | null
  role: string | null
  observedDatabase: string | null
  schemas: {
    design: string
    editorial: string
    editorialThesisTable: string
  }
  migrations: {
    designExpected: string
    designApplied: boolean
    prospectorExpected: string
    prospectorApplied: boolean
  }
  checks: {
    ping: 'ok' | 'unavailable'
    sharedConfig: 'ok' | 'misconfigured'
    canonicalTables: 'ok' | 'unavailable'
  }
  reasons: string[]
}

export const DEFAULT_DESIGN_MIGRATION = '0033_thesis_mapping.sql'
export const DEFAULT_PROSPECTOR_MIGRATION = '0061_editorial_workflow_safety'

function assertSafeIdentifier(value: string, label: string): string {
  if (!/^[a-z_][a-z0-9_]*$/u.test(value)) {
    throw new Error(`Identificador inválido para ${label}.`)
  }
  return value
}

export async function checkDesignApiReadiness(
  db: ReadinessQueryable,
  env: NodeJS.ProcessEnv = process.env,
): Promise<DesignReadinessResult> {
  const designSchema = env.DESIGN_SCHEMA ?? 'public'
  const editorialSchema = env.EDITORIAL_SCHEMA ?? 'public'
  const editorialThesisTable = env.EDITORIAL_THESIS_TABLE ?? 'theses'
  const expectedDesignMigration = env.EXPECTED_DESIGN_MIGRATION ?? DEFAULT_DESIGN_MIGRATION
  const expectedProspectorMigration = env.EXPECTED_DB_MIGRATION ?? DEFAULT_PROSPECTOR_MIGRATION
  const enforceShared = env.NODE_ENV === 'production' || env.REQUIRE_SHARED_EDITORIAL === 'true'
  const expectedDatabase = env.EXPECTED_DB_NAME ?? (enforceShared || designSchema === 'design' ? 'prospector' : null)

  const reasons: string[] = []
  let ping: 'ok' | 'unavailable' = 'unavailable'
  let observedDatabase: string | null = null
  let role: string | null = null
  let designApplied = false
  let prospectorApplied = false
  let canonicalTables: 'ok' | 'unavailable' = 'unavailable'

  try {
    await db.execute(sql`SELECT 1`)
    ping = 'ok'
  } catch {
    reasons.push('database_ping_failed')
  }

  let sharedConfigOk = true
  if (enforceShared || designSchema !== 'public' || editorialSchema !== 'public') {
    if (designSchema !== 'design') {
      sharedConfigOk = false
      reasons.push(`design_schema_mismatch:${designSchema}`)
    }
    if (editorialSchema !== 'editorial') {
      sharedConfigOk = false
      reasons.push(`editorial_schema_mismatch:${editorialSchema}`)
    }
    if (editorialThesisTable !== 'theses') {
      sharedConfigOk = false
      reasons.push(`editorial_thesis_table_mismatch:${editorialThesisTable}`)
    }
  }

  if (ping === 'ok') {
    try {
      const ctx = await db.execute(sql`SELECT current_database() AS db, current_user AS role`)
      observedDatabase = typeof ctx.rows[0]?.db === 'string' ? ctx.rows[0].db : null
      role = typeof ctx.rows[0]?.role === 'string' ? ctx.rows[0].role : null
      if (expectedDatabase && observedDatabase !== expectedDatabase) {
        sharedConfigOk = false
        reasons.push(`database_mismatch:${observedDatabase ?? 'unknown'}`)
      }
    } catch {
      sharedConfigOk = false
      reasons.push('database_identity_check_failed')
    }

    try {
      const safeDesignSchema = assertSafeIdentifier(designSchema, 'DESIGN_SCHEMA')
      const designMig = await db.execute(
        sql`SELECT EXISTS(SELECT 1 FROM ${sql.raw(`"${safeDesignSchema}"."design_schema_migrations"`)} WHERE version = ${expectedDesignMigration}) AS applied`,
      )
      designApplied = designMig.rows[0]?.applied === true
      if (!designApplied) reasons.push(`missing_design_migration:${expectedDesignMigration}`)
    } catch {
      reasons.push(`design_migrations_unreadable:${designSchema}`)
    }

    try {
      const prospectorMig = await db.execute(
        sql`SELECT EXISTS(SELECT 1 FROM public.schema_migrations WHERE version = ${expectedProspectorMigration}) AS applied`,
      )
      prospectorApplied = prospectorMig.rows[0]?.applied === true
      if (!prospectorApplied) reasons.push(`missing_prospector_migration:${expectedProspectorMigration}`)
    } catch {
      reasons.push('prospector_migrations_unreadable')
    }

    try {
      const safeDesignSchema = assertSafeIdentifier(designSchema, 'DESIGN_SCHEMA')
      const safeEditorialSchema = assertSafeIdentifier(editorialSchema, 'EDITORIAL_SCHEMA')
      const safeThesisTable = assertSafeIdentifier(editorialThesisTable, 'EDITORIAL_THESIS_TABLE')

      const baseTablesCheck = await db.execute(sql`
        SELECT
          (SELECT c.relkind FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = ${safeEditorialSchema} AND c.relname = 'unified_creatives') AS creatives_kind,
          (SELECT c.relkind FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = ${safeEditorialSchema} AND c.relname = ${safeThesisTable}) AS theses_kind,
          (SELECT c.relkind FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = ${safeDesignSchema} AND c.relname = 'creative_projects') AS projects_kind
      `)
      const row = baseTablesCheck.rows[0] ?? {}
      if (row.creatives_kind !== 'r' || row.theses_kind !== 'r' || row.projects_kind !== 'r') {
        reasons.push('canonical_base_tables_missing_or_view')
      } else {
        await db.execute(sql`SELECT 1 FROM ${sql.raw(`"${safeEditorialSchema}"."unified_creatives"`)} LIMIT 1`)
        await db.execute(sql`SELECT id, slug, title, summary, core_statement, full_text, status, priority, weight, tone, depth_level, audience_stage, description, tenets, active, origin, design_thesis_id, allowed_cta, recommended_formats, vocabulary, forbidden_words, beliefs_to_reinforce, beliefs_to_combat, common_errors, tags, version, created_at, updated_at FROM ${sql.raw(`"${safeEditorialSchema}"."${safeThesisTable}"`)} LIMIT 1`)
        await db.execute(sql`SELECT 1 FROM ${sql.raw(`"${safeDesignSchema}"."creative_projects"`)} LIMIT 1`)
        canonicalTables = 'ok'
      }
    } catch {
      reasons.push('canonical_tables_unreadable')
    }
  }

  const ready =
    ping === 'ok' &&
    sharedConfigOk &&
    designApplied &&
    prospectorApplied &&
    canonicalTables === 'ok'

  return {
    status: ready ? 'ready' : 'not_ready',
    database: ping,
    expectedDatabase,
    role,
    observedDatabase,
    schemas: {
      design: designSchema,
      editorial: editorialSchema,
      editorialThesisTable,
    },
    migrations: {
      designExpected: expectedDesignMigration,
      designApplied,
      prospectorExpected: expectedProspectorMigration,
      prospectorApplied,
    },
    checks: {
      ping,
      sharedConfig: sharedConfigOk ? 'ok' : 'misconfigured',
      canonicalTables,
    },
    reasons,
  }
}
