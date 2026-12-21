import { readFileSync } from 'node:fs'
import path from 'node:path'

const root = path.resolve(import.meta.dirname, '..')
const validateRendered = process.argv.includes('--validate-rendered')

if (validateRendered) {
  const renderedText = readFileSync(0, 'utf8')
  const rendered = JSON.parse(renderedText)
  const services = rendered.services ?? {}
  const dbServices = ['prospector-migrate', 'prospector-web', 'design-migrate', 'design-api']
  const issues = []

  const extractDbName = (value) => {
    if (typeof value !== 'string' || !value) return null
    try {
      return new URL(value).pathname.replace(/^\//, '') || null
    } catch {
      const match = value.match(/\/([a-zA-Z0-9_-]+)(?:\?|$)/)
      return match?.[1] ?? null
    }
  }

  for (const name of dbServices) {
    const env = services[name]?.environment ?? {}
    const dbName = extractDbName(env.DATABASE_URL)
    if (dbName !== 'prospector') {
      issues.push(`${name}: database=${dbName ?? 'unset'} (expected=prospector)`)
    }
  }

  const designApiEnv = services['design-api']?.environment ?? {}
  if (designApiEnv.DESIGN_SCHEMA !== 'design') issues.push(`design-api: DESIGN_SCHEMA=${designApiEnv.DESIGN_SCHEMA ?? 'unset'} (expected=design)`)
  if (designApiEnv.EDITORIAL_SCHEMA !== 'editorial') issues.push(`design-api: EDITORIAL_SCHEMA=${designApiEnv.EDITORIAL_SCHEMA ?? 'unset'} (expected=editorial)`)
  if (designApiEnv.EDITORIAL_THESIS_TABLE !== 'theses') issues.push(`design-api: EDITORIAL_THESIS_TABLE=${designApiEnv.EDITORIAL_THESIS_TABLE ?? 'unset'} (expected=theses)`)
  if (designApiEnv.PROSPECTOR_DATABASE_URL) issues.push('design-api: PROSPECTOR_DATABASE_URL must be empty in shared-database mode')

  const designMigrateEnv = services['design-migrate']?.environment ?? {}
  if (designMigrateEnv.DESIGN_MIGRATION_SCHEMA !== 'design') {
    issues.push(`design-migrate: DESIGN_MIGRATION_SCHEMA=${designMigrateEnv.DESIGN_MIGRATION_SCHEMA ?? 'unset'} (expected=design)`)
  }

  const prospectorWebEnv = services['prospector-web']?.environment ?? {}
  if (prospectorWebEnv.EDITORIAL_SCHEMA !== 'editorial') {
    issues.push(`prospector-web: EDITORIAL_SCHEMA=${prospectorWebEnv.EDITORIAL_SCHEMA ?? 'unset'} (expected=editorial)`)
  }
  if (prospectorWebEnv.EXPECTED_DB_MIGRATION !== '0061_editorial_workflow_safety') {
    issues.push(`prospector-web: EXPECTED_DB_MIGRATION=${prospectorWebEnv.EXPECTED_DB_MIGRATION ?? 'unset'} (expected=0061_editorial_workflow_safety)`)
  }

  const prospectorMigrateEnv = services['prospector-migrate']?.environment ?? {}
  if (prospectorMigrateEnv.MIGRATIONS_TO !== '0061_editorial_workflow_safety') {
    issues.push(`prospector-migrate: MIGRATIONS_TO=${prospectorMigrateEnv.MIGRATIONS_TO ?? 'unset'} (expected=0061_editorial_workflow_safety)`)
  }

  // O executor vive no profile "editorial-runtime": só é validado quando o
  // render inclui o profile (deploy com executor gerenciado).
  const requireExecutor = process.argv.includes('--require-executor')
  const executorEnv = services['editorial-executor']?.environment ?? null
  if (executorEnv === null) {
    if (requireExecutor) {
      issues.push('editorial-executor: ausente no Compose renderizado (profile editorial-runtime não ativado)')
    }
  } else {
    if (executorEnv.EDITORIAL_SCHEMA !== 'editorial') {
      issues.push(`editorial-executor: EDITORIAL_SCHEMA=${executorEnv.EDITORIAL_SCHEMA ?? 'unset'} (expected=editorial)`)
    }
    if (executorEnv.EXPECTED_DB_MIGRATION !== '0061_editorial_workflow_safety') {
      issues.push(`editorial-executor: EXPECTED_DB_MIGRATION=${executorEnv.EXPECTED_DB_MIGRATION ?? 'unset'} (expected=0061_editorial_workflow_safety)`)
    }
    if (String(executorEnv.NODE_ENV ?? '') !== 'production') {
      issues.push(`editorial-executor: NODE_ENV=${executorEnv.NODE_ENV ?? 'unset'} (expected=production)`)
    }
  }

  if (issues.length > 0) {
    throw new Error(
      `Configuração incompatível para banco compartilhado (database=prospector, schemas=design/editorial, role=prospector_app, migration=0061_editorial_workflow_safety): ${issues.join('; ')}`,
    )
  }

  console.log('Rendered Compose verified: database=prospector, schemas=design/editorial, migration=0061_editorial_workflow_safety.')
  process.exit(0)
}

const compose = readFileSync(path.join(root, 'docker', 'docker-compose.phase7.yml'), 'utf8')
const productionCompose = readFileSync(path.join(root, 'docker', 'docker-compose.production.yml'), 'utf8')
const sharedCompose = readFileSync(path.join(root, 'docker', 'docker-compose.editorial-shared.yml'), 'utf8')
const deployScript = readFileSync(path.join(root, 'deploy', 'deploy-editorial-production-local.sh'), 'utf8')
const workflowFile = readFileSync(path.join(root, '.github', 'workflows', 'deploy.yml'), 'utf8')
const caddy = readFileSync(path.join(root, 'docker', 'Caddyfile.phase7'), 'utf8')

const requiredServices = ['prospector-migrate', 'prospector-web', 'design-migrate', 'design-api', 'design-web', 'editorial-caddy']
for (const service of requiredServices) if (!compose.includes(`  ${service}:`)) throw new Error(`Fase 7 compose is missing service ${service}`)
for (const marker of ['host.docker.internal:6432/prospector', 'host.docker.internal:6432/rota_design', 'condition: service_completed_successfully', 'healthcheck:', 'restart: unless-stopped']) {
  if (!compose.includes(marker)) throw new Error(`Fase 7 compose is missing ${marker}`)
}
for (const marker of ['path /prospector /prospector/*', 'reverse_proxy prospector-web:3000', 'reverse_proxy design-api:3001', 'reverse_proxy design-web:80']) {
  if (!caddy.includes(marker)) throw new Error(`Fase 7 Caddyfile is missing ${marker}`)
}
for (const forbidden of ['dokploy', 'worker-engine-m', 'scheduler:', 'prometheus:', 'grafana:', 'postgres:']) {
  if (compose.includes(forbidden)) throw new Error(`Legacy runtime marker remains in Fase 7 compose: ${forbidden}`)
}
if (compose.includes('editorial-redis') || compose.includes('REDIS_URL') || compose.includes('redis:')) throw new Error('Redis must not be present in the editorial runtime compose')
for (const marker of ['ghcr.io/leoalvespak-alt/prospector-platform-web:${IMAGE_TAG', 'ghcr.io/leoalvespak-alt/prospector-platform-migrations:${IMAGE_TAG', 'ghcr.io/leoalvespak-alt/rota-design-api:${IMAGE_TAG', 'ghcr.io/leoalvespak-alt/rota-design-web:${IMAGE_TAG', '127.0.0.1:8080:80']) {
  if (!productionCompose.includes(marker)) throw new Error(`Production compose is missing ${marker}`)
}
for (const [name, content] of [['phase7', compose], ['production', productionCompose]]) {
  if (!content.includes('EXPECTED_DB_MIGRATION: "0045_task_runtime"')) {
    throw new Error(`${name} compose must require baseline migration 0045_task_runtime before shared overlay`)
  }
}
for (const marker of ['DESIGN_SCHEMA: design', 'EDITORIAL_SCHEMA: editorial', 'EDITORIAL_THESIS_TABLE: theses', 'MIGRATIONS_TO: 0061_editorial_workflow_safety', 'EXPECTED_DB_MIGRATION: 0061_editorial_workflow_safety', 'EXPECTED_DB_NAME: prospector']) {
  if (!sharedCompose.includes(marker)) throw new Error(`Shared editorial overlay is missing ${marker}`)
}
if (!/editorial-executor:[\s\S]*EDITORIAL_SCHEMA: editorial/u.test(sharedCompose)) {
  throw new Error('editorial-executor no overlay compartilhado precisa de EDITORIAL_SCHEMA: editorial')
}
if (!deployScript.includes('docker-compose.editorial-shared.yml')) {
  throw new Error('deploy-editorial-production-local.sh must default to docker-compose.editorial-shared.yml')
}
if (!workflowFile.includes('docker-compose.editorial-shared.yml')) {
  throw new Error('.github/workflows/deploy.yml must specify docker-compose.editorial-shared.yml')
}
for (const forbidden of ['prospector-platform-worker', 'redis:', 'qdrant:', 'dokploy']) {
  if (productionCompose.includes(forbidden)) throw new Error(`Legacy production runtime marker remains: ${forbidden}`)
}
console.log('Editorial compose covers Prospector, Design, shared editorial overlay and Caddy with PostgreSQL/PgBouncer endpoints.')
