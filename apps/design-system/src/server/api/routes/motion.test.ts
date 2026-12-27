import { Hono, type Context } from 'hono'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from './helpers'
import { pool } from '../db'
import { motionRoutes } from './motion'
import { motionCatalog } from '@/server/motion/catalog'
import { motionDefaults } from '@/features/motion-library/contract'
import { createPilotSession, MOTION_PILOT_COOKIE } from '@/server/motion/pilot'

vi.mock('../auth', () => ({
  getAuthenticatedUserId: (c: Context) => c.req.header('x-test-owner') ?? 'pilot-a',
  rateLimit: () => async (_c: Context, next: () => Promise<void>) => next(),
}))
vi.mock('../db', () => ({ pool: { query: vi.fn(), connect: vi.fn() } }))
vi.mock('@/server/motion/storage', () => ({ privateMotionStorage: vi.fn() }))

const app = new Hono().route('/motion', motionRoutes)
app.onError((error, c) => error instanceof ApiError ? c.json({ error: error.detail }, error.status as 400) : c.json({ error: 'Erro' }, 500))
const request = (path: string, init?: RequestInit) => {
  const headers = new Headers(init?.headers)
  if (!headers.has('Cookie')) headers.set('Cookie', `${MOTION_PILOT_COOKIE}=${createPilotSession(headers.get('x-test-owner') ?? 'pilot-a')}`)
  return app.request(`/motion${path}`, { ...init, headers })
}
const template = motionCatalog.items.find(item => item.id === 'rota-template-urgente-plantao')!
const selection = { catalogVersion: motionCatalog.version, aspect: '9:16', renderer: 'hyperframes',
  items: [{ id: template.id, order: 1, params: motionDefaults(template) }] }
const submit = () => request('/jobs', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Idempotency-Key': 'teste-chave-123' },
  body: JSON.stringify({ selection, assets: {} }) })

describe('rotas Motion com banco simulado', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubEnv('MOTION_AUDIENCE', 'pilot'); vi.stubEnv('MOTION_ACCESS_USER_IDS', 'pilot-a,pilot-c')
    vi.stubEnv('API_SESSION_SECRET', 'test-session-secret-01234567890123456789')
    vi.stubEnv('MOTION_PILOT_CREDENTIALS', JSON.stringify({ 'pilot-a': 'a'.repeat(32), 'pilot-c': 'c'.repeat(32) }))
    vi.stubEnv('MOTION_RENDER_ENABLED', 'false'); vi.stubEnv('MOTION_GSAP_CONFIRMED', 'false')
  })
  afterEach(() => vi.unstubAllEnvs())

  it('limita o catálogo à lista piloto e aos IDs liberados', async () => {
    expect((await request('/catalog', { headers: { 'x-test-owner': 'pilot-b' } })).status).toBe(403)
    const response = await request('/catalog')
    const body = await response.json() as { items: unknown[]; presets: unknown[]; catalogSha256: string }
    expect(response.status).toBe(200); expect(body.items).toHaveLength(471); expect(body.presets).toHaveLength(4)
    expect(body.catalogSha256).toMatch(/^[a-f0-9]{64}$/)
    expect((await request('/catalog/ausente')).status).toBe(404)
  })

  it('exige código piloto válido e rejeita sessão adulterada', async () => {
    const noCookie = { Cookie: '' }
    expect((await request('/catalog', { headers: noCookie })).status).toBe(403)
    const login = (token: string) => request('/pilot', { method: 'POST', headers: { ...noCookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) })
    expect((await login('x'.repeat(32))).status).toBe(403)
    const response = await login('c'.repeat(32))
    expect(response.status).toBe(200)
    const cookie = response.headers.get('set-cookie')!.split(';')[0]!
    expect((await request('/catalog', { headers: { Cookie: cookie } })).status).toBe(200)
    expect((await request('/catalog', { headers: { Cookie: `${cookie}x` } })).status).toBe(403)
  })

  it('bloqueia submissão sem as duas confirmações', async () => {
    expect((await submit()).status).toBe(503)
    vi.stubEnv('MOTION_RENDER_ENABLED', 'true')
    expect((await submit()).status).toBe(503)
    expect(pool.connect).not.toHaveBeenCalled()
  })

  it('reutiliza a mesma chave e recusa conteúdo diferente', async () => {
    vi.stubEnv('MOTION_RENDER_ENABLED', 'true'); vi.stubEnv('MOTION_GSAP_CONFIRMED', 'true')
    let requestHash = ''
    const client = { release: vi.fn(), query: vi.fn(async (sql: string, params?: unknown[]) => {
      if (sql.includes('idempotency_key=$2')) return { rows: requestHash ? [{ id: 'job-1', request_hash: requestHash }] : [] }
      if (sql.includes('count(*)')) return { rows: [{ total: 0, own: 0 }] }
      if (sql.includes('INSERT INTO') && sql.includes('motion_jobs')) {
        requestHash = String(params?.[2]); return { rows: [{ id: 'job-1' }] }
      }
      return { rows: [] }
    }) }
    vi.mocked(pool.connect).mockResolvedValue(client as never)
    expect((await submit()).status).toBe(201)
    expect((await submit()).status).toBe(201)
    expect(client.query.mock.calls.filter(([sql]) => sql.includes('INSERT INTO') && sql.includes('motion_jobs'))).toHaveLength(1)
    requestHash = 'divergente'
    expect((await submit()).status).toBe(409)
  })

  it('consulta jobs e cancelamento com o proprietário da sessão', async () => {
    vi.mocked(pool.query).mockResolvedValue({ rows: [] } as never)
    expect((await request('/jobs')).status).toBe(200)
    const id = '11111111-1111-4111-8111-111111111111'
    expect((await request(`/jobs/${id}/cancel`, { method: 'POST' })).status).toBe(404)
    const calls = vi.mocked(pool.query).mock.calls
    expect(calls[0]?.[1]).toEqual(['pilot-a'])
    expect(calls[1]?.[1]).toEqual([id, 'pilot-a'])
  })
})
