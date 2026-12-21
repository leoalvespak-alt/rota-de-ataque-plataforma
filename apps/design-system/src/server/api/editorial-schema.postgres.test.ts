import { randomUUID } from 'node:crypto'
import { drizzle } from 'drizzle-orm/node-postgres'
import { eq } from 'drizzle-orm'
import { Pool } from 'pg'
import { describe, expect, it } from 'vitest'
import { editorialCampaigns, editorialPlans, editorialTheses, editorialThesisVersions } from '@/db/editorial-schema'
import { checkDesignApiReadiness } from './readiness'

const url = process.env.TEST_EDITORIAL_DATABASE_URL

describe.skipIf(!url)('contrato editorial no PostgreSQL compartilhado', () => {
  it('lista, lê e grava tese, revisão e plano com a role da aplicação', async () => {
    const pool = new Pool({ connectionString: url })
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      await client.query('SET LOCAL ROLE prospector_app')
      const db = drizzle({ client })
      const slug = `qa-${randomUUID()}`
      const [thesis] = await db.insert(editorialTheses).values({ slug, title: 'Tese de QA', coreStatement: 'Enunciado de teste', description: 'Descrição de teste' }).returning()
      expect(thesis).toBeDefined()
      const rows = await db.select().from(editorialTheses).where(eq(editorialTheses.id, thesis!.id))
      expect(rows[0]?.slug).toBe(slug)
      await db.insert(editorialThesisVersions).values({ thesisId: thesis!.id, version: 1, snapshot: { title: thesis!.title } }).onConflictDoNothing()
      const [campaign] = await db.insert(editorialCampaigns).values({ title: 'Campanha QA', startDate: '2026-12-01', endDate: '2026-12-31' }).returning()
      const [plan] = await db.insert(editorialPlans).values({ campaignId: campaign!.id, title: 'Plano QA', periodStart: '2026-12-01', periodEnd: '2026-12-31' }).returning()
      expect(plan?.campaignId).toBe(campaign!.id)
      const database = (await client.query<{ name: string }>('SELECT current_database() AS name')).rows[0]!.name
      const readiness = await checkDesignApiReadiness(db, { NODE_ENV: 'production', DESIGN_SCHEMA: 'design', EDITORIAL_SCHEMA: 'editorial', EDITORIAL_THESIS_TABLE: 'theses', EXPECTED_DB_NAME: database })
      expect(readiness.reasons).toEqual([])
      expect(readiness.status).toBe('ready')
    } finally {
      await client.query('ROLLBACK')
      client.release()
      await pool.end()
    }
  })
})
