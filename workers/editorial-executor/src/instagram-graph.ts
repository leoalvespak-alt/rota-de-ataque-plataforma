export function instagramGraphConfig(env = process.env) {
  const accountId = env.META_INSTAGRAM_ACCOUNT_ID?.trim()
  const baseUrl = env.META_GRAPH_BASE_URL?.trim().replace(/\/+$/, '') || 'https://graph.instagram.com'
  const version = env.META_API_VERSION?.trim() || 'v26.0'
  if (!accountId || !/^v\d+\.\d+$/.test(version)) return null

  if (baseUrl === 'https://graph.facebook.com') {
    const token = env.META_PAGE_ACCESS_TOKEN?.trim()
    if (!token) return null
    return { accountId, baseUrl, version, token, pageId: env.META_FACEBOOK_PAGE_ID?.trim() }
  }
  if (baseUrl === 'https://graph.instagram.com') {
    const token = env.META_INSTAGRAM_ACCESS_TOKEN?.trim()
    if (!token) return null
    return { accountId, baseUrl, version, token, pageId: undefined }
  }
  return null
}
