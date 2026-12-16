import type { Context } from 'hono'
import { z } from 'zod'
import {
  createProfileSchema,
  changePinSchema,
  patchMeSchema,
  unlockProfileSchema,
  unlockSchema,
} from '../../shared/schemas'
import type {
  AuthProfileResponse,
  AvatarUploadResponse,
  ProfilePickerItem,
  ProfilesResponse,
  UnlockResponse,
  UpdateMeResponse,
} from '../../shared/types'
import { displayNameKey } from '../../shared/validation'
import { constantTimeEqual, hashPin, issueDeviceToken, issueProfileToken, verifyPin } from '../auth'
import type { AppEnv } from '../context'
import { ApiError } from '../errors'
import { clientIp, parseJson } from '../http'
import {
  findProfileById,
  findProfileByNameKey,
  hasAvatar,
  isUniqueNameError,
  listActiveProfiles,
  toProfileSummary,
} from '../profiles'
import { consumeRateLimit, isRateLimited } from '../rateLimit'

export const UNLOCK_LIMIT = 10
export const UNLOCK_WINDOW_SECONDS = 600
export const PIN_LIMIT = 5
export const PIN_WINDOW_SECONDS = 300

const MAX_AVATAR_BYTES = 1_000_000
const AVATAR_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])
const D1_AVATAR_KEY = 'd1'
const avatarJsonSchema = z.object({
  contentType: z.string(),
  dataBase64: z.string().min(1).max(1_400_000),
})

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunk = 0x8000
  for (let offset = 0; offset < bytes.length; offset += chunk) {
    const part = bytes.subarray(offset, offset + chunk)
    for (const byte of part) binary += String.fromCharCode(byte)
  }
  return btoa(binary)
}

function base64ToBytes(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value)
  const bytes = new Uint8Array(new ArrayBuffer(binary.length))
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }
  return bytes
}

async function saveAvatar(
  db: D1Database,
  avatars: R2Bucket | undefined,
  profileId: string,
  bytes: Uint8Array,
  contentType: string,
  updatedAt: string,
): Promise<void> {
  if (avatars) {
    const key = `avatars/${profileId}`
    await avatars.put(key, bytes, { httpMetadata: { contentType } })
    await db.batch([
      db
        .prepare(
          'UPDATE profiles SET avatar_key = ?, avatar_updated_at = ?, updated_at = ? WHERE id = ?',
        )
        .bind(key, updatedAt, updatedAt, profileId),
      db.prepare('DELETE FROM avatars WHERE profile_id = ?').bind(profileId),
    ])
    return
  }
  await db.batch([
    db
      .prepare(
        `INSERT INTO avatars (profile_id, content_type, data_base64, updated_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(profile_id) DO UPDATE SET
           content_type = excluded.content_type,
           data_base64 = excluded.data_base64,
           updated_at = excluded.updated_at`,
      )
      .bind(profileId, contentType, bytesToBase64(bytes), updatedAt),
    db
      .prepare(
        'UPDATE profiles SET avatar_key = ?, avatar_updated_at = ?, updated_at = ? WHERE id = ?',
      )
      .bind(D1_AVATAR_KEY, updatedAt, updatedAt, profileId),
  ])
}

function nameTaken(): ApiError {
  return new ApiError(409, 'NAME_TAKEN', 'That display name is already taken')
}

export async function handleUnlock(c: Context<AppEnv>): Promise<Response> {
  const data = await parseJson(c, unlockSchema)
  const key = `unlock:${clientIp(c)}`
  if (await isRateLimited(c.env.DB, key, UNLOCK_LIMIT, UNLOCK_WINDOW_SECONDS)) {
    throw new ApiError(429, 'RATE_LIMITED', 'Too many attempts. Try again later.')
  }
  if (!constantTimeEqual(data.code, c.env.GROUP_CODE)) {
    await consumeRateLimit(c.env.DB, key, UNLOCK_LIMIT, UNLOCK_WINDOW_SECONDS)
    throw new ApiError(401, 'INVALID_CODE', 'Incorrect group code')
  }
  const body: UnlockResponse = { deviceToken: await issueDeviceToken(c.env) }
  return c.json(body)
}

export async function handleListProfiles(c: Context<AppEnv>): Promise<Response> {
  const rows = await listActiveProfiles(c.env.DB)
  const profiles: ProfilePickerItem[] = rows.map((row) => ({
    id: row.id,
    displayName: row.display_name,
    hasAvatar: hasAvatar(row),
  }))
  const body: ProfilesResponse = { profiles }
  return c.json(body)
}

export async function handleCreateProfile(c: Context<AppEnv>): Promise<Response> {
  const data = await parseJson(c, createProfileSchema)
  const db = c.env.DB
  const nameKey = displayNameKey(data.displayName)
  if (await findProfileByNameKey(db, nameKey)) throw nameTaken()

  const { salt, hash } = await hashPin(data.pin)
  const id = crypto.randomUUID()
  const now = new Date().toISOString()
  try {
    await db
      .prepare(
        `INSERT INTO profiles (
          id, display_name, display_name_norm, card_number, avatar_key, avatar_updated_at,
          pin_salt, pin_hash, pin_version, removed_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, NULL, NULL, ?, ?, 1, NULL, ?, ?)`,
      )
      .bind(id, data.displayName, nameKey, data.cardNumber, salt, hash, now, now)
      .run()
  } catch (error) {
    if (isUniqueNameError(error)) throw nameTaken()
    throw error
  }

  const row = await findProfileById(db, id)
  if (!row) throw new ApiError(500, 'INTERNAL_ERROR', 'Profile could not be created')
  const body: AuthProfileResponse = {
    profile: toProfileSummary(row),
    profileToken: await issueProfileToken(c.env, id, row.pin_version),
  }
  return c.json(body, 201)
}

export async function handleUnlockProfilePin(c: Context<AppEnv>): Promise<Response> {
  const data = await parseJson(c, unlockProfileSchema)
  const id = c.req.param('id') ?? ''
  const db = c.env.DB
  const key = `pin:${id}:${clientIp(c)}`
  if (await isRateLimited(db, key, PIN_LIMIT, PIN_WINDOW_SECONDS)) {
    throw new ApiError(429, 'RATE_LIMITED', 'Too many attempts. Try again later.')
  }
  const row = await findProfileById(db, id)
  if (!row || row.removed_at !== null) throw new ApiError(404, 'NOT_FOUND', 'Profile not found')
  if (!(await verifyPin(data.pin, row.pin_salt, row.pin_hash))) {
    await consumeRateLimit(db, key, PIN_LIMIT, PIN_WINDOW_SECONDS)
    throw new ApiError(401, 'INVALID_PIN', 'Incorrect PIN')
  }
  const body: AuthProfileResponse = {
    profile: toProfileSummary(row),
    profileToken: await issueProfileToken(c.env, row.id, row.pin_version),
  }
  return c.json(body)
}

export async function handleUploadAvatar(c: Context<AppEnv>): Promise<Response> {
  const profile = c.get('profile')
  if (!profile) throw new ApiError(401, 'UNAUTHORIZED', 'Profile unlock required')
  const contentType = (c.req.header('content-type') ?? '').split(';')[0]?.trim().toLowerCase() ?? ''
  if (!AVATAR_TYPES.has(contentType)) {
    throw new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Avatar must be JPEG, PNG or WebP')
  }
  const contentLength = Number(c.req.header('content-length') ?? '0')
  if (Number.isFinite(contentLength) && contentLength > MAX_AVATAR_BYTES) {
    throw new ApiError(413, 'PAYLOAD_TOO_LARGE', 'Avatar must be at most 1 MB')
  }
  const body = await c.req.arrayBuffer()
  if (body.byteLength === 0) throw new ApiError(400, 'INVALID_BODY', 'Avatar image is empty')
  if (body.byteLength > MAX_AVATAR_BYTES) {
    throw new ApiError(413, 'PAYLOAD_TOO_LARGE', 'Avatar must be at most 1 MB')
  }
  const db = c.env.DB
  const updatedAt = new Date().toISOString()
  await saveAvatar(db, c.env.AVATARS, profile.id, new Uint8Array(body), contentType, updatedAt)
  const response: AvatarUploadResponse = { hasAvatar: true, updatedAt }
  return c.json(response)
}

export async function handleUploadAvatarJson(c: Context<AppEnv>): Promise<Response> {
  const profile = c.get('profile')
  if (!profile) throw new ApiError(401, 'UNAUTHORIZED', 'Profile unlock required')
  const data = await parseJson(c, avatarJsonSchema)
  const contentType = data.contentType.split(';')[0]?.trim().toLowerCase() ?? ''
  if (!AVATAR_TYPES.has(contentType)) {
    throw new ApiError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Avatar must be JPEG, PNG or WebP')
  }
  let bytes: Uint8Array<ArrayBuffer>
  try {
    bytes = base64ToBytes(data.dataBase64)
  } catch {
    throw new ApiError(400, 'INVALID_BODY', 'Avatar data is invalid')
  }
  if (bytes.byteLength === 0) throw new ApiError(400, 'INVALID_BODY', 'Avatar image is empty')
  if (bytes.byteLength > MAX_AVATAR_BYTES) {
    throw new ApiError(413, 'PAYLOAD_TOO_LARGE', 'Avatar must be at most 1 MB')
  }
  const updatedAt = new Date().toISOString()
  await saveAvatar(c.env.DB, c.env.AVATARS, profile.id, bytes, contentType, updatedAt)
  const response: AvatarUploadResponse = { hasAvatar: true, updatedAt }
  return c.json(response)
}

export async function handleGetAvatar(c: Context<AppEnv>): Promise<Response> {
  const id = c.req.param('id') ?? ''
  const db = c.env.DB
  const row = await findProfileById(db, id)
  if (!row || row.removed_at !== null || !row.avatar_key) {
    throw new ApiError(404, 'NOT_FOUND', 'Avatar not found')
  }
  const avatars = c.env.AVATARS
  if (avatars && row.avatar_key !== D1_AVATAR_KEY) {
    const object = await avatars.get(row.avatar_key)
    if (object) {
      const headers = new Headers()
      headers.set('Content-Type', object.httpMetadata?.contentType ?? 'image/jpeg')
      headers.set('Cache-Control', 'private, no-store')
      headers.set('Content-Length', String(object.size))
      return new Response(object.body, { status: 200, headers })
    }
  }
  const stored = await db
    .prepare('SELECT content_type, data_base64 FROM avatars WHERE profile_id = ?')
    .bind(id)
    .first<{ content_type: string; data_base64: string }>()
  if (!stored) throw new ApiError(404, 'NOT_FOUND', 'Avatar not found')
  const bytes = base64ToBytes(stored.data_base64)
  const headers = new Headers()
  headers.set('Content-Type', stored.content_type)
  headers.set('Cache-Control', 'private, no-store')
  headers.set('Content-Length', String(bytes.byteLength))
  return new Response(bytes, { status: 200, headers })
}

export async function handlePatchMe(c: Context<AppEnv>): Promise<Response> {
  const profile = c.get('profile')
  if (!profile) throw new ApiError(401, 'UNAUTHORIZED', 'Profile unlock required')
  const data = await parseJson(c, patchMeSchema)
  const db = c.env.DB
  const nextName = data.displayName ?? profile.display_name
  const nextNameKey = displayNameKey(nextName)
  if (data.displayName !== undefined) {
    if (await findProfileByNameKey(db, nextNameKey, profile.id)) throw nameTaken()
  }
  const nextCard = data.cardNumber === undefined ? profile.card_number : data.cardNumber
  const now = new Date().toISOString()
  try {
    await db
      .prepare(
        'UPDATE profiles SET display_name = ?, display_name_norm = ?, card_number = ?, updated_at = ? WHERE id = ?',
      )
      .bind(nextName, nextNameKey, nextCard, now, profile.id)
      .run()
  } catch (error) {
    if (isUniqueNameError(error)) throw nameTaken()
    throw error
  }
  const body: UpdateMeResponse = {
    profile: toProfileSummary({
      ...profile,
      display_name: nextName,
      display_name_norm: nextNameKey,
      card_number: nextCard,
      updated_at: now,
    }),
  }
  return c.json(body)
}

export async function handleChangePin(c: Context<AppEnv>): Promise<Response> {
  const profile = c.get('profile')
  if (!profile) throw new ApiError(401, 'UNAUTHORIZED', 'Profile unlock required')
  const data = await parseJson(c, changePinSchema)
  const db = c.env.DB
  const key = `pin:${profile.id}:${clientIp(c)}`
  if (await isRateLimited(db, key, PIN_LIMIT, PIN_WINDOW_SECONDS)) {
    throw new ApiError(429, 'RATE_LIMITED', 'Too many attempts. Try again later.')
  }
  if (!(await verifyPin(data.currentPin, profile.pin_salt, profile.pin_hash))) {
    await consumeRateLimit(db, key, PIN_LIMIT, PIN_WINDOW_SECONDS)
    throw new ApiError(401, 'INVALID_PIN', 'Current PIN is incorrect')
  }
  const { salt, hash } = await hashPin(data.newPin)
  const nextVersion = profile.pin_version + 1
  const now = new Date().toISOString()
  const result = await db
    .prepare(
      'UPDATE profiles SET pin_salt = ?, pin_hash = ?, pin_version = ?, updated_at = ? WHERE id = ? AND removed_at IS NULL AND pin_version = ?',
    )
    .bind(salt, hash, nextVersion, now, profile.id, profile.pin_version)
    .run()
  if (!result.meta.changes) {
    throw new ApiError(409, 'CONFLICT', 'PIN changed elsewhere; please retry')
  }
  return c.json({ profileToken: await issueProfileToken(c.env, profile.id, nextVersion) })
}
