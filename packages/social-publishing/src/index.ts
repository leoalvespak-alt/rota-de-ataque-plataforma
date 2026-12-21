export type SocialChannel = 'instagram' | 'threads'

export interface ApprovedPublication {
  channel: SocialChannel
  caption: string
  imageUrl?: string
  imageUrls?: string[]
  approvedBy: string
  externalAccountId?: string
  format?: string
  onContainerCreated?: (id: string) => Promise<void>
  idempotencyKey?: string
}

export interface PublicationResult {
  channel: SocialChannel
  status: 'published' | 'failed' | 'disabled' | 'unknown'
  externalId: string | null
  /** Container ID to inspect when the publish request may have succeeded without a receipt. */
  reconciliationId?: string | null
  permalink?: string | null
  error: string | null
  attempts: number
}

export interface RecentPost {
  id: string
  text: string
  permalink: string | null
  timestamp: string | null
}

export type SocialEnvironment = Record<string, string | undefined>
type Requester = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>

function currentEnvironment(): SocialEnvironment {
  const runtime = (globalThis as typeof globalThis & { process?: { env?: SocialEnvironment } }).process
  return runtime?.env ?? {}
}

function value(env: SocialEnvironment, key: string): string | undefined {
  const item = env[key]?.trim()
  return item || undefined
}

function assertApproved(publication: ApprovedPublication): void {
  if (!publication.approvedBy.trim()) throw new Error('A publicação precisa de aprovação humana')
  if (!publication.caption.trim()) throw new Error('A publicação precisa de legenda')
}

async function requestWithRetry(requester: Requester, input: RequestInfo | URL, init: RequestInit, maxAttempts: number): Promise<{ response: Response; attempts: number }> {
  let attempts = 0
  let response: Response
  do {
    attempts++
    response = await requester(input, init)
    if (response.ok || (response.status < 500 && response.status !== 429) || attempts >= maxAttempts) return { response, attempts }
  } while (attempts < maxAttempts)
  return { response, attempts }
}

async function publishContainerOnce(
  requester: Requester,
  input: RequestInfo | URL,
  init: RequestInit,
  channel: SocialChannel,
  containerId: string,
  priorAttempts: number,
  failureLabel: string,
): Promise<PublicationResult> {
  let response: Response
  try {
    response = await requester(input, init)
  } catch {
    return {
      channel,
      status: 'unknown',
      externalId: null,
      reconciliationId: containerId,
      error: 'Meta publish outcome is unknown; reconcile this container before retrying',
      attempts: priorAttempts + 1,
    }
  }

  const data = await response.json().catch(() => ({})) as { id?: string; permalink?: string; error?: { message?: string } }
  if (response.ok && data.id) {
    return {
      channel,
      status: 'published',
      externalId: data.id,
      permalink: data.permalink ?? null,
      error: null,
      attempts: priorAttempts + 1,
    }
  }

  if (response.status === 408 || response.status === 429 || response.status >= 500 || response.ok) {
    return {
      channel,
      status: 'unknown',
      externalId: null,
      reconciliationId: containerId,
      error: 'Meta publish outcome is unknown; reconcile this container before retrying',
      attempts: priorAttempts + 1,
    }
  }

  return {
    channel,
    status: 'failed',
    externalId: null,
    error: data.error?.message ?? `${failureLabel} (${response.status})`,
    attempts: priorAttempts + 1,
  }
}

export class MetaSocialPublisher {
  constructor(
    private readonly config: { accessToken: string; apiVersion: string; baseUrl: string; instagramAccountId?: string; threadsUserId?: string; threadsEnabled: boolean },
    private readonly requester: Requester = fetch,
  ) {}

  isAccountConfigured(channel: SocialChannel, remoteId: string): boolean {
    return Boolean(remoteId && remoteId === (channel === 'instagram' ? this.config.instagramAccountId : this.config.threadsUserId)
      && (channel !== 'threads' || this.config.threadsEnabled))
  }

  async publish(publication: ApprovedPublication): Promise<PublicationResult> {
    assertApproved(publication)
    if (publication.channel === 'instagram' || publication.channel === 'threads') {
      const configured = publication.channel === 'instagram' ? this.config.instagramAccountId : this.config.threadsUserId
      if (!configured || !publication.externalAccountId || configured !== publication.externalAccountId) {
        return { channel: publication.channel, status: 'disabled', externalId: null, error: 'Conta remota não corresponde à configuração verificada', attempts: 0 }
      }
      const count = publication.imageUrls?.length ?? (publication.imageUrl ? 1 : 0)
      const valid = publication.channel === 'threads' ? publication.format === 'threads_text' && count === 0
        : (publication.format === 'instagram_feed' && count === 1) || (publication.format === 'instagram_carousel' && count >= 2 && count <= 10)
      if (!valid) return { channel: publication.channel, status: 'disabled', externalId: null, error: 'Formato sem capacidade verificada para a mídia', attempts: 0 }
    }
    if (publication.channel === 'instagram') return this.publishInstagram(publication)
    if (publication.channel === 'threads') return this.publishThreads(publication)
    return {
      channel: publication.channel,
      status: 'failed',
      externalId: null,
      error: `Unsupported channel: ${String(publication.channel)}`,
      attempts: 0,
    }
  }

  async status(channel: SocialChannel, externalId: string): Promise<{ channel: SocialChannel; externalId: string; status: string; permalink: string | null; raw: unknown }> {
    const result = await requestWithRetry(
      this.requester,
      `${this.config.baseUrl}/${this.config.apiVersion}/${encodeURIComponent(externalId)}?fields=id,status_code,status,permalink&access_token=${encodeURIComponent(this.config.accessToken)}`,
      { method: 'GET' },
      3,
    )
    const raw = await result.response.json().catch(() => ({}))
    if (!result.response.ok) throw new Error(`Meta status failed (${result.response.status})`)
    const data = raw as { status_code?: string; status?: string; permalink?: string }
    return {
      channel,
      externalId,
      status: data.status_code ?? data.status ?? 'unknown',
      permalink: data.permalink ?? null,
      raw,
    }
  }

  /**
   * Leitura autenticada das últimas publicações do canal. Usada pela reconciliação
   * de resultado incerto: nunca escreve, nunca publica.
   */
  async recentPosts(channel: SocialChannel, limit = 25, externalAccountId?: string): Promise<RecentPost[]> {
    const configured = channel === 'instagram' ? this.config.instagramAccountId : this.config.threadsUserId
    if (!externalAccountId || externalAccountId !== configured) throw new Error('Conta remota divergente da configuração verificada')
    const safeLimit = Math.min(Math.max(1, Math.trunc(limit)), 50)
    const root = channel === 'instagram'
      ? (this.config.instagramAccountId
          ? `${this.config.baseUrl}/${this.config.apiVersion}/${encodeURIComponent(this.config.instagramAccountId)}`
          : null)
      : (this.config.threadsEnabled && this.config.threadsUserId
          ? `${this.config.baseUrl}/${this.config.apiVersion}/${encodeURIComponent(this.config.threadsUserId)}`
          : null)
    if (!root) throw new Error(channel === 'instagram' ? 'Instagram account is not configured' : 'Threads is not enabled/configured')

    const fields = channel === 'instagram' ? 'id,caption,permalink,timestamp' : 'id,text,permalink,timestamp'
    const edge = channel === 'instagram' ? 'media' : 'threads'
    const result = await requestWithRetry(
      this.requester,
      `${root}/${edge}?fields=${fields}&limit=${safeLimit}&access_token=${encodeURIComponent(this.config.accessToken)}`,
      { method: 'GET' },
      3,
    )
    const raw = await result.response.json().catch(() => ({})) as {
      data?: Array<{ id?: string; caption?: string; text?: string; permalink?: string; timestamp?: string }>
      error?: { message?: string }
    }
    if (!result.response.ok) throw new Error(`Meta recent posts failed (${result.response.status})`)
    return (raw.data ?? [])
      .filter((item): item is { id: string } & typeof item => typeof item.id === 'string' && item.id.length > 0)
      .map((item) => ({
        id: item.id,
        text: item.caption ?? item.text ?? '',
        permalink: item.permalink ?? null,
        timestamp: item.timestamp ?? null,
      }))
  }

  private async publishInstagram(publication: ApprovedPublication): Promise<PublicationResult> {
    if (!this.config.instagramAccountId) {
      return { channel: 'instagram', status: 'disabled', externalId: null, error: 'Instagram account is not configured', attempts: 0 }
    }
    const urls = publication.imageUrls && publication.imageUrls.length > 0
      ? publication.imageUrls
      : publication.imageUrl
        ? [publication.imageUrl]
        : []

    if (urls.length === 0) {
      return { channel: 'instagram', status: 'failed', externalId: null, error: 'Instagram publication requires imageUrl or imageUrls', attempts: 0 }
    }

    const root = `${this.config.baseUrl}/${this.config.apiVersion}/${encodeURIComponent(this.config.instagramAccountId)}`

    // Multi-image carousel (2..10 ordered items)
    if (urls.length > 1) {
      if (urls.length > 10) {
        return { channel: 'instagram', status: 'failed', externalId: null, error: 'Instagram carousel supports at most 10 items', attempts: 0 }
      }
      const childIds: string[] = []
      let totalAttempts = 0
      for (const imageUrl of urls) {
        const child = await requestWithRetry(
          this.requester,
          `${root}/media`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ image_url: imageUrl, is_carousel_item: true, access_token: this.config.accessToken }),
          },
          3,
        )
        totalAttempts += child.attempts
        const childData = await child.response.json().catch(() => ({})) as { id?: string; error?: { message?: string } }
        if (!child.response.ok || !childData.id) {
          return {
            channel: 'instagram',
            status: 'failed',
            externalId: null,
            error: childData.error?.message ?? `Meta carousel child failed (${child.response.status})`,
            attempts: totalAttempts,
          }
        }
        childIds.push(childData.id)
      }

      const carousel = await requestWithRetry(
        this.requester,
        `${root}/media`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            media_type: 'CAROUSEL',
            children: childIds.join(','),
            caption: publication.caption,
            access_token: this.config.accessToken,
          }),
        },
        3,
      )
      totalAttempts += carousel.attempts
      const carouselData = await carousel.response.json().catch(() => ({})) as { id?: string; error?: { message?: string } }
      if (!carousel.response.ok || !carouselData.id) {
        return {
          channel: 'instagram',
          status: 'failed',
          externalId: null,
          error: carouselData.error?.message ?? `Meta carousel container failed (${carousel.response.status})`,
          attempts: totalAttempts,
        }
      }
      await publication.onContainerCreated?.(carouselData.id)
      return publishContainerOnce(
        this.requester,
        `${root}/media_publish`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ creation_id: carouselData.id, access_token: this.config.accessToken }),
        },
        'instagram',
        carouselData.id,
        totalAttempts,
        'Meta carousel publish failed',
      )
    }

    // Single image feed post
    const container = await requestWithRetry(
      this.requester,
      `${root}/media`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image_url: urls[0], caption: publication.caption, access_token: this.config.accessToken }),
      },
      3,
    )
    const containerData = await container.response.json().catch(() => ({})) as { id?: string; error?: { message?: string } }
    if (!container.response.ok || !containerData.id) {
      return {
        channel: 'instagram',
        status: 'failed',
        externalId: null,
        error: containerData.error?.message ?? `Meta container failed (${container.response.status})`,
        attempts: container.attempts,
      }
    }
    await publication.onContainerCreated?.(containerData.id)
    return publishContainerOnce(
      this.requester,
      `${root}/media_publish`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ creation_id: containerData.id, access_token: this.config.accessToken }),
      },
      'instagram',
      containerData.id,
      container.attempts,
      'Meta publish failed',
    )
  }

  private async publishThreads(publication: ApprovedPublication): Promise<PublicationResult> {
    if (!this.config.threadsEnabled || !this.config.threadsUserId) {
      return { channel: 'threads', status: 'disabled', externalId: null, error: 'Threads is not enabled/configured', attempts: 0 }
    }
    const root = `${this.config.baseUrl}/${this.config.apiVersion}/${encodeURIComponent(this.config.threadsUserId)}`
    const container = await requestWithRetry(
      this.requester,
      `${root}/threads`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ media_type: 'TEXT', text: publication.caption, access_token: this.config.accessToken }),
      },
      3,
    )
    const containerData = await container.response.json().catch(() => ({})) as { id?: string; error?: { message?: string } }
    if (!container.response.ok || !containerData.id) {
      return {
        channel: 'threads',
        status: 'failed',
        externalId: null,
        error: containerData.error?.message ?? `Threads container failed (${container.response.status})`,
        attempts: container.attempts,
      }
    }
    await publication.onContainerCreated?.(containerData.id)
    return publishContainerOnce(
      this.requester,
      `${root}/threads_publish`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ creation_id: containerData.id, access_token: this.config.accessToken }),
      },
      'threads',
      containerData.id,
      container.attempts,
      'Threads publish failed',
    )
  }
}

export function createMetaSocialPublisher(env: SocialEnvironment = currentEnvironment(), requester: Requester = fetch): MetaSocialPublisher | null {
  if (value(env, 'META_SOCIAL_PUBLISHING_ENABLED') !== 'true') return null
  const accessToken = value(env, 'META_PAGE_ACCESS_TOKEN')
    ?? value(env, 'META_INSTAGRAM_ACCESS_TOKEN')
    ?? value(env, 'META_SOCIAL_ACCESS_TOKEN')
    ?? value(env, 'META_ACCESS_TOKEN')
  if (!accessToken) return null
  return new MetaSocialPublisher({
    accessToken,
    apiVersion: value(env, 'META_API_VERSION') ?? 'v26.0',
    baseUrl: value(env, 'META_GRAPH_BASE_URL') ?? 'https://graph.facebook.com',
    instagramAccountId: value(env, 'META_INSTAGRAM_ACCOUNT_ID'),
    threadsUserId: value(env, 'THREADS_USER_ID'),
    threadsEnabled: value(env, 'THREADS_API_ENABLED') === 'true',
  }, requester)
}
