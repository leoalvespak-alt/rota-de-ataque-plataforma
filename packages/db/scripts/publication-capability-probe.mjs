#!/usr/bin/env node
// Prova de capacidade Meta: SOMENTE LEITURA. Nunca imprime token, e-mail ou identificador completo.
// Retorna ok quando as credenciais do ambiente acessam a conta IG, a página e a listagem de mídias.
const env = process.env
const graph = (env.META_GRAPH_BASE_URL ?? 'https://graph.facebook.com').replace(/\/+$/u, '')
const version = env.META_API_VERSION ?? 'v26.0'
const igId = env.META_INSTAGRAM_ACCOUNT_ID?.trim()
const pageId = env.META_FACEBOOK_PAGE_ID?.trim()
const token = (env.META_PAGE_ACCESS_TOKEN ?? env.META_INSTAGRAM_ACCESS_TOKEN ?? env.META_ACCESS_TOKEN ?? '').trim()

const mask = (value) => (typeof value === 'string' && value.length > 4 ? `${value.slice(0, 2)}***${value.slice(-2)}` : 'unset')

async function getJson(path) {
  const url = `${graph}/${version}/${path}${path.includes('?') ? '&' : '?'}access_token=${encodeURIComponent(token)}`
  const response = await fetch(url, { method: 'GET' })
  const body = await response.json().catch(() => ({}))
  return { status: response.status, ok: response.ok, body }
}

if (!token || !igId || !pageId) {
  console.log(JSON.stringify({ ok: false, reason: 'missing_credentials', token: Boolean(token), instagramAccount: Boolean(igId), page: Boolean(pageId) }, null, 2))
  process.exit(0)
}

const page = await getJson(`${pageId}?fields=id,name`)
const instagram = await getJson(`${igId}?fields=id,username`)
const media = await getJson(`${igId}/media?fields=id,permalink,timestamp&limit=3`)
const threadsToken = Boolean(env.THREADS_ACCESS_TOKEN?.trim())
const threadsUser = Boolean(env.THREADS_USER_ID?.trim())

console.log(JSON.stringify({
  ok: page.ok && instagram.ok && media.ok,
  graph: `${graph}/${version}`,
  page: { status: page.status, reachable: page.ok, id: mask(pageId) },
  instagram: { status: instagram.status, reachable: instagram.ok, id: mask(igId), username: instagram.body?.username ?? null },
  recentMedia: {
    status: media.status,
    reachable: media.ok,
    returned: Array.isArray(media.body?.data) ? media.body.data.length : 0,
    error: media.body?.error?.message ?? null,
  },
  threads: { credential: threadsToken, userId: threadsUser },
  capability: {
    instagramFeed: page.ok && instagram.ok && media.ok,
    reconciliationRead: media.ok,
    threads: threadsToken && threadsUser,
  },
}, null, 2))
