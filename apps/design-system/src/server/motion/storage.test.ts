import { afterEach, describe, expect, it, vi } from 'vitest'
import { isPrivateMotionPolicy, isR2Endpoint, motionStorage } from './storage'

describe('credenciais do bucket Motion', () => {
  afterEach(() => vi.unstubAllEnvs())
  it('recusa credenciais compartilhadas e bucket existente do Design', () => {
    vi.stubEnv('S3_ENDPOINT', 'https://storage.example.test')
    vi.stubEnv('S3_ACCESS_KEY_ID', 'shared-test')
    vi.stubEnv('S3_MOTION_ACCESS_KEY_ID', 'shared-test')
    vi.stubEnv('S3_MOTION_SECRET_ACCESS_KEY', 'test-only')
    vi.stubEnv('S3_BUCKET_MOTION', 'motion-test')
    expect(() => motionStorage()).toThrow()
    vi.stubEnv('S3_MOTION_ACCESS_KEY_ID', 'motion-test')
    vi.stubEnv('S3_BUCKET', 'motion-test')
    expect(() => motionStorage()).toThrow()
    vi.stubEnv('S3_BUCKET', 'design-test')
    vi.stubEnv('S3_SHARED_ACCESS_KEY_ID', 'motion-test')
    expect(() => motionStorage()).toThrow()
  })

  it('recusa acesso público e principais com curingas na política', () => {
    const policy = (statement: object) => JSON.stringify({ Statement: [{ Effect: 'Allow', ...statement }] })
    expect(isPrivateMotionPolicy(policy({ Principal: { AWS: 'arn:aws:iam::123456789012:role/motion' } }))).toBe(true)
    expect(isPrivateMotionPolicy(policy({ Principal: '*' }))).toBe(false)
    expect(isPrivateMotionPolicy(policy({ Principal: { AWS: 'arn:aws:iam::*:root' } }))).toBe(false)
    expect(isPrivateMotionPolicy(policy({ NotPrincipal: { AWS: 'role' } }))).toBe(false)
    expect(isPrivateMotionPolicy('inválida')).toBe(false)
  })

  it('reconhece somente endpoints HTTPS do R2', () => {
    expect(isR2Endpoint('https://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com')).toBe(true)
    expect(isR2Endpoint('https://0123456789abcdef0123456789abcdef.eu.r2.cloudflarestorage.com')).toBe(true)
    expect(isR2Endpoint('http://0123456789abcdef0123456789abcdef.r2.cloudflarestorage.com')).toBe(false)
    expect(isR2Endpoint('https://r2.cloudflarestorage.com.example.org')).toBe(false)
  })
})
