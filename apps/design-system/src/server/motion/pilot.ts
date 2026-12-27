import { createHmac, timingSafeEqual } from 'node:crypto'
import type { Context } from 'hono'
import { getCookie } from 'hono/cookie'

export const MOTION_PILOT_COOKIE = 'rda_motion_pilot'
export const MOTION_PILOT_TTL = 8 * 60 * 60

function equal(left: string, right: string) {
  const a = Buffer.from(left), b = Buffer.from(right)
  return a.length === b.length && timingSafeEqual(a, b)
}

export function pilotOwnerForToken(token: string, allowed: string[]) {
  if (token.length < 32 || token.length > 256) return null
  try {
    const credentials: unknown = JSON.parse(process.env.MOTION_PILOT_CREDENTIALS ?? '{}')
    if (!credentials || typeof credentials !== 'object' || Array.isArray(credentials)) return null
    let owner: string | null = null
    for (const [id, secret] of Object.entries(credentials)) {
      if (typeof secret === 'string' && secret.length >= 32 && equal(token, secret) && allowed.includes(id)) owner = id
    }
    return owner
  } catch { return null }
}

function signature(payload: string) {
  const secret = process.env.API_SESSION_SECRET
  if (!secret || secret.length < 32) return null
  return createHmac('sha256', secret).update(`motion-pilot:${payload}`).digest('base64url')
}

export function createPilotSession(owner: string) {
  const payload = Buffer.from(JSON.stringify({ owner, expires: Math.floor(Date.now() / 1000) + MOTION_PILOT_TTL })).toString('base64url')
  const sig = signature(payload)
  return sig ? `${payload}.${sig}` : null
}

export function verifyPilotSession(c: Context, allowed: string[]) {
  const value = getCookie(c, MOTION_PILOT_COOKIE)
  if (!value) return null
  const parts = value.split('.')
  if (parts.length !== 2) return null
  const [payload, sig] = parts
  if (!payload || !sig) return null
  const expected = signature(payload)
  if (!expected || !equal(sig, expected)) return null
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { owner?: string; expires?: number }
    return parsed.owner && allowed.includes(parsed.owner) && typeof parsed.expires === 'number' && parsed.expires > Date.now() / 1000 ? parsed.owner : null
  } catch { return null }
}

export function motionOwner(c: Context) {
  return c.get('motionOwner' as never) as string
}
