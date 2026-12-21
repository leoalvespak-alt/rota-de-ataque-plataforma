import { describe, expect, it, vi } from 'vitest'
import { MetaSocialPublisher, createMetaSocialPublisher, type ApprovedPublication } from './index.js'

function publishVerified(publisher: MetaSocialPublisher, publication: ApprovedPublication) {
  const count = publication.imageUrls?.length ?? (publication.imageUrl ? 1 : 0)
  return publisher.publish({
    ...publication,
    externalAccountId: publication.channel === 'threads' ? 'threads-1' : 'ig-1',
    format: publication.channel === 'threads' ? 'threads_text' : count > 1 ? 'instagram_carousel' : 'instagram_feed',
  })
}

describe('official social publishing', () => {
  it('does not create an integration without explicit enablement and a token', () => {
    expect(createMetaSocialPublisher({})).toBeNull()
    expect(createMetaSocialPublisher({ META_SOCIAL_PUBLISHING_ENABLED: 'true' })).toBeNull()
  })

  it('requires approval and publishes Instagram through the official Graph flow', async () => {
    const requester = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 'container-1' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 'media-1' }), { status: 200 }))
    const publisher = new MetaSocialPublisher({ accessToken: 'secret', apiVersion: 'v26.0', baseUrl: 'https://graph.example', instagramAccountId: 'ig-1', threadsEnabled: false }, requester)
    await expect(publishVerified(publisher, { channel: 'instagram', caption: 'Aprovado', imageUrl: 'https://cdn.example/post.jpg', approvedBy: 'operator@example.com' })).resolves.toMatchObject({ status: 'published', externalId: 'media-1', attempts: 2 })
    await expect(publishVerified(publisher, { channel: 'instagram', caption: 'Sem aprovação', approvedBy: '' })).rejects.toThrow('aprovação humana')
    expect(requester).toHaveBeenCalledTimes(2)
  })

  it('keeps Threads disabled unless official configuration is explicit', async () => {
    const publisher = new MetaSocialPublisher({ accessToken: 'secret', apiVersion: 'v26.0', baseUrl: 'https://graph.example', threadsEnabled: false }, vi.fn())
    await expect(publishVerified(publisher, { channel: 'threads', caption: 'Aprovado', approvedBy: 'operator@example.com' })).resolves.toMatchObject({ status: 'disabled' })
  })

  it('marks an ambiguous Instagram publish response unknown and does not retry it', async () => {
    const requester = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 'container-1' }), { status: 200 }))
      .mockResolvedValueOnce(new Response('gateway error', { status: 503 }))
    const publisher = new MetaSocialPublisher({ accessToken: 'secret', apiVersion: 'v26.0', baseUrl: 'https://graph.example', instagramAccountId: 'ig-1', threadsEnabled: false }, requester)

    await expect(publishVerified(publisher, { channel: 'instagram', caption: 'Aprovado', imageUrl: 'https://cdn.example/post.jpg', approvedBy: 'operator@example.com' })).resolves.toMatchObject({
      status: 'unknown',
      externalId: null,
      reconciliationId: 'container-1',
      attempts: 2,
    })
    expect(requester).toHaveBeenCalledTimes(2)
  })

  it('marks a lost Threads publish response unknown and does not retry it', async () => {
    const requester = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 'container-2' }), { status: 200 }))
      .mockRejectedValueOnce(new Error('connection closed'))
    const publisher = new MetaSocialPublisher({ accessToken: 'secret', apiVersion: 'v26.0', baseUrl: 'https://graph.example', threadsUserId: 'threads-1', threadsEnabled: true }, requester)

    await expect(publishVerified(publisher, { channel: 'threads', caption: 'Aprovado', approvedBy: 'operator@example.com' })).resolves.toMatchObject({
      status: 'unknown',
      externalId: null,
      reconciliationId: 'container-2',
      attempts: 2,
    })
    expect(requester).toHaveBeenCalledTimes(2)
  })

  it('returns an explicit publish rejection as failed without retrying', async () => {
    const requester = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 'container-3' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: 'Invalid media' } }), { status: 400 }))
    const publisher = new MetaSocialPublisher({ accessToken: 'secret', apiVersion: 'v26.0', baseUrl: 'https://graph.example', instagramAccountId: 'ig-1', threadsEnabled: false }, requester)

    await expect(publishVerified(publisher, { channel: 'instagram', caption: 'Aprovado', imageUrl: 'https://cdn.example/post.jpg', approvedBy: 'operator@example.com' })).resolves.toMatchObject({
      status: 'failed',
      externalId: null,
      attempts: 2,
    })
    expect(requester).toHaveBeenCalledTimes(2)
  })

  it('publishes an ordered Instagram carousel (child containers + carousel container + media_publish)', async () => {
    const requester = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 'child-1' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 'child-2' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 'carousel-1' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ id: 'published-carousel-1' }), { status: 200 }))
    const publisher = new MetaSocialPublisher({ accessToken: 'secret', apiVersion: 'v26.0', baseUrl: 'https://graph.example', instagramAccountId: 'ig-1', threadsEnabled: false }, requester)

    await expect(publishVerified(publisher, {
      channel: 'instagram',
      caption: 'Carrossel aprovado',
      imageUrls: ['https://cdn.example/01.jpg', 'https://cdn.example/02.jpg'],
      approvedBy: 'operator@example.com',
    })).resolves.toMatchObject({
      status: 'published',
      externalId: 'published-carousel-1',
      attempts: 4,
    })
    expect(requester).toHaveBeenCalledTimes(4)
  })

  it('blocks a mismatched account and unverified formats before making requests', async () => {
    const requester = vi.fn()
    const publisher = new MetaSocialPublisher({ accessToken: 'secret', apiVersion: 'v26.0', baseUrl: 'https://graph.example', instagramAccountId: 'ig-1', threadsEnabled: false }, requester)
    const base: ApprovedPublication = { channel: 'instagram', caption: 'Aprovado', imageUrl: 'https://cdn.example/post.jpg', approvedBy: 'operator', format: 'instagram_feed' }
    await expect(publisher.publish({ ...base, externalAccountId: 'ig-2' })).resolves.toMatchObject({ status: 'disabled', attempts: 0 })
    await expect(publisher.publish({ ...base, externalAccountId: 'ig-1', format: 'instagram_story' })).resolves.toMatchObject({ status: 'disabled', attempts: 0 })
    expect(requester).not.toHaveBeenCalled()
  })

  it('rejects unsupported channels without falling back to Instagram', async () => {
    const requester = vi.fn()
    const publisher = new MetaSocialPublisher({ accessToken: 'secret', apiVersion: 'v26.0', baseUrl: 'https://graph.example', instagramAccountId: 'ig-1', threadsEnabled: false }, requester)

    await expect(publishVerified(publisher, {
      channel: 'tiktok' as never,
      caption: 'Texto',
      approvedBy: 'operator@example.com',
    })).resolves.toMatchObject({
      status: 'failed',
      error: 'Unsupported channel: tiktok',
      attempts: 0,
    })
    expect(requester).not.toHaveBeenCalled()
  })
})
