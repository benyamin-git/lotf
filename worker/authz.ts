import type { MiddlewareHandler } from 'hono'
import type { Context } from 'hono'
import { verifyDeviceToken, verifyProfileToken } from './auth'
import type { AppEnv } from './context'
import { ApiError } from './errors'
import { findProfileById, type ProfileRow } from './profiles'

function readBearer(header: string | undefined): string | null {
  if (!header) return null
  const match = /^Bearer\s+(.+)$/i.exec(header.trim())
  return match?.[1]?.trim() || null
}

async function authenticateProfile(c: Context<AppEnv>): Promise<ProfileRow | null> {
  const token = readBearer(c.req.header('Authorization'))
  if (!token) return null
  const payload = await verifyProfileToken(c.env, token)
  if (!payload) return null
  const profile = await findProfileById(c.env.DB, payload.profileId)
  if (!profile || profile.removed_at !== null || profile.pin_version !== payload.pinVersion) {
    return null
  }
  return profile
}

export const requireDevice: MiddlewareHandler<AppEnv> = async (c, next) => {
  const token = readBearer(c.req.header('Authorization'))
  if (!token || !(await verifyDeviceToken(c.env, token))) {
    throw new ApiError(401, 'UNAUTHORIZED', 'Device unlock required')
  }
  c.set('deviceToken', token)
  await next()
}

export const requireProfile: MiddlewareHandler<AppEnv> = async (c, next) => {
  const profile = await authenticateProfile(c)
  if (!profile) throw new ApiError(401, 'UNAUTHORIZED', 'Profile unlock required')
  c.set('profile', profile)
  await next()
}

export const requireAny: MiddlewareHandler<AppEnv> = async (c, next) => {
  const token = readBearer(c.req.header('Authorization'))
  if (token && (await verifyDeviceToken(c.env, token))) {
    c.set('deviceToken', token)
    await next()
    return
  }
  const profile = await authenticateProfile(c)
  if (!profile) throw new ApiError(401, 'UNAUTHORIZED', 'Unlock required')
  c.set('profile', profile)
  await next()
}
