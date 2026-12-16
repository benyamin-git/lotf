import { env } from 'cloudflare:workers'
import { beforeEach, describe, expect, it } from 'vitest'
import type {
  AuthProfileResponse,
  AvatarUploadResponse,
  ProfileSummary,
  UnlockResponse,
} from '../../shared/types'
import {
  GROUP_CODE,
  api,
  createProfile,
  errorOf,
  jsonBody,
  listProfiles,
  resetDb,
  unlock,
} from './helpers'

beforeEach(async () => {
  await resetDb()
})

describe('health and CORS', () => {
  it('returns health without auth', async () => {
    const response = await api('/api/health')
    expect(response.status).toBe(200)
    expect(await jsonBody<{ ok: boolean }>(response)).toEqual({ ok: true })
  })

  it('allows any origin and auth headers on preflight', async () => {
    const preflight = await api('/api/profiles', {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://friends.example',
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'authorization,content-type',
      },
    })
    expect(preflight.status).toBeLessThan(300)
    expect(preflight.headers.get('access-control-allow-origin')).toBe('*')
    const allowHeaders = preflight.headers.get('access-control-allow-headers') ?? ''
    expect(allowHeaders.toLowerCase()).toContain('authorization')
    expect(allowHeaders.toLowerCase()).toContain('content-type')

    const health = await api('/api/health', { headers: { Origin: 'https://friends.example' } })
    expect(health.headers.get('access-control-allow-origin')).toBe('*')
  })

  it('returns JSON 404 for unknown routes and 400 for malformed JSON', async () => {
    const notFound = await api('/api/nope')
    expect(notFound.status).toBe(404)
    expect((await errorOf(notFound)).code).toBe('NOT_FOUND')

    const malformed = await api('/api/auth/unlock', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{bad',
    })
    expect(malformed.status).toBe(400)
    expect((await errorOf(malformed)).code).toBe('INVALID_BODY')
  })
})

describe('group code unlock', () => {
  it('rejects a wrong code and accepts the group code', async () => {
    const wrong = await api('/api/auth/unlock', {
      method: 'POST',
      headers: { 'cf-connecting-ip': '198.51.100.20' },
      body: JSON.stringify({ code: 'nope' }),
    })
    expect(wrong.status).toBe(401)
    expect((await errorOf(wrong)).code).toBe('INVALID_CODE')

    const ok = await api('/api/auth/unlock', {
      method: 'POST',
      headers: { 'cf-connecting-ip': '198.51.100.21' },
      body: JSON.stringify({ code: GROUP_CODE }),
    })
    expect(ok.status).toBe(200)
    const body = await jsonBody<UnlockResponse>(ok)
    expect(typeof body.deviceToken).toBe('string')
    expect(body.deviceToken.split('.')).toHaveLength(2)
  })

  it('rejects an empty code with validation error', async () => {
    const response = await api('/api/auth/unlock', {
      method: 'POST',
      body: JSON.stringify({ code: '  ' }),
    })
    expect(response.status).toBe(400)
    expect((await errorOf(response)).code).toBe('VALIDATION_ERROR')
  })

  it('rate limits unlock after 10 failures per IP', async () => {
    const ip = '198.51.100.30'
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const response = await api('/api/auth/unlock', {
        method: 'POST',
        headers: { 'cf-connecting-ip': ip },
        body: JSON.stringify({ code: 'wrong-code' }),
      })
      expect(response.status).toBe(401)
    }
    const blocked = await api('/api/auth/unlock', {
      method: 'POST',
      headers: { 'cf-connecting-ip': ip },
      body: JSON.stringify({ code: GROUP_CODE }),
    })
    expect(blocked.status).toBe(429)
    expect((await errorOf(blocked)).code).toBe('RATE_LIMITED')

    const otherIp = await api('/api/auth/unlock', {
      method: 'POST',
      headers: { 'cf-connecting-ip': '198.51.100.31' },
      body: JSON.stringify({ code: GROUP_CODE }),
    })
    expect(otherIp.status).toBe(200)
  })
})

describe('device auth and profile creation', () => {
  it('requires a device token on device routes', async () => {
    const noToken = await api('/api/profiles')
    expect(noToken.status).toBe(401)
    expect((await errorOf(noToken)).code).toBe('UNAUTHORIZED')

    const badToken = await api('/api/profiles', {}, 'not-a-token')
    expect(badToken.status).toBe(401)

    const createNoToken = await api('/api/profiles', {
      method: 'POST',
      body: JSON.stringify({ displayName: 'Sara', pin: '1234' }),
    })
    expect(createNoToken.status).toBe(401)

    const patchNoToken = await api('/api/me', {
      method: 'PATCH',
      body: JSON.stringify({ displayName: 'X' }),
    })
    expect(patchNoToken.status).toBe(401)

    const avatarNoToken = await api('/api/me/avatar', {
      method: 'PUT',
      headers: { 'Content-Type': 'image/png' },
      body: new Uint8Array([1, 2, 3]),
    })
    expect(avatarNoToken.status).toBe(401)
  })

  it('rejects profile tokens on device-only routes', async () => {
    const deviceToken = await unlock()
    const { profileToken } = await createProfile(deviceToken, 'Sara')
    const response = await api('/api/profiles', {}, profileToken)
    expect(response.status).toBe(401)
  })

  it('creates profiles, normalizes the card and rejects duplicates case-insensitively', async () => {
    const deviceToken = await unlock()
    const created = await createProfile(deviceToken, '  Sara  ', '1234', {
      cardNumber: '6037 9912 3456 7890',
    })
    expect(created.profile).toMatchObject({
      displayName: 'Sara',
      cardNumber: '6037991234567890',
      hasAvatar: false,
    })
    expect(typeof created.profile.id).toBe('string')
    expect(typeof created.profileToken).toBe('string')

    const duplicate = await api(
      '/api/profiles',
      { method: 'POST', body: JSON.stringify({ displayName: 'SARA', pin: '4321' }) },
      deviceToken,
    )
    expect(duplicate.status).toBe(409)
    expect((await errorOf(duplicate)).code).toBe('NAME_TAKEN')

    await createProfile(deviceToken, 'Nima')
    const list = await listProfiles(deviceToken)
    expect(list.profiles.map((profile) => profile.displayName).sort()).toEqual(['Nima', 'Sara'])
    expect(list.profiles.find((profile) => profile.displayName === 'Sara')).toMatchObject({
      hasAvatar: false,
    })
    expect(list.profiles.every((profile) => !('cardNumber' in profile))).toBe(true)
  })

  it('validates profile fields', async () => {
    const deviceToken = await unlock()
    const invalidBodies = [
      { displayName: '', pin: '1234' },
      { displayName: 'Sara', pin: '123' },
      { displayName: 'Sara', pin: '1234567' },
      { displayName: 'Sara', pin: '12a4' },
      { displayName: 'Sara', pin: '1234', cardNumber: '6037' },
      { displayName: 'a'.repeat(33), pin: '1234' },
    ]
    for (const body of invalidBodies) {
      const response = await api(
        '/api/profiles',
        { method: 'POST', body: JSON.stringify(body) },
        deviceToken,
      )
      expect(response.status, JSON.stringify(body)).toBe(400)
      expect((await errorOf(response)).code).toBe('VALIDATION_ERROR')
    }
  })
})

describe('profile PIN unlock', () => {
  it('unlocks with the correct PIN and rejects a wrong PIN', async () => {
    const deviceToken = await unlock()
    const created = await createProfile(deviceToken, 'Sara', '1234')
    const id = created.profile.id

    const wrong = await api(
      `/api/profiles/${id}/pin`,
      {
        method: 'POST',
        headers: { 'cf-connecting-ip': '198.51.100.40' },
        body: JSON.stringify({ pin: '9999' }),
      },
      deviceToken,
    )
    expect(wrong.status).toBe(401)
    expect((await errorOf(wrong)).code).toBe('INVALID_PIN')

    const ok = await api(
      `/api/profiles/${id}/pin`,
      {
        method: 'POST',
        headers: { 'cf-connecting-ip': '198.51.100.41' },
        body: JSON.stringify({ pin: '1234' }),
      },
      deviceToken,
    )
    expect(ok.status).toBe(200)
    const body = await jsonBody<AuthProfileResponse>(ok)
    expect(body.profile.id).toBe(id)
    expect(body.profile.displayName).toBe('Sara')
    expect(typeof body.profileToken).toBe('string')
  })

  it('returns 404 for an unknown profile', async () => {
    const deviceToken = await unlock()
    const response = await api(
      '/api/profiles/does-not-exist/pin',
      { method: 'POST', body: JSON.stringify({ pin: '1234' }) },
      deviceToken,
    )
    expect(response.status).toBe(404)
  })

  it('rate limits PIN unlock after 5 failures per profile and IP', async () => {
    const deviceToken = await unlock()
    const created = await createProfile(deviceToken, 'Sara', '1234')
    const id = created.profile.id
    const ip = '198.51.100.50'
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const response = await api(
        `/api/profiles/${id}/pin`,
        {
          method: 'POST',
          headers: { 'cf-connecting-ip': ip },
          body: JSON.stringify({ pin: '0000' }),
        },
        deviceToken,
      )
      expect(response.status).toBe(401)
    }
    const blocked = await api(
      `/api/profiles/${id}/pin`,
      {
        method: 'POST',
        headers: { 'cf-connecting-ip': ip },
        body: JSON.stringify({ pin: '1234' }),
      },
      deviceToken,
    )
    expect(blocked.status).toBe(429)
    expect((await errorOf(blocked)).code).toBe('RATE_LIMITED')
  })
})

describe('profile update and PIN change', () => {
  it('updates name and card, enforces unique names and allows clearing the card', async () => {
    const deviceToken = await unlock()
    const sara = await createProfile(deviceToken, 'Sara')
    const nima = await createProfile(deviceToken, 'Nima')

    const update = await api(
      '/api/me',
      {
        method: 'PATCH',
        body: JSON.stringify({
          displayName: '  Sara  Updated ',
          cardNumber: '6037-9912-3456-7890',
        }),
      },
      sara.profileToken,
    )
    expect(update.status).toBe(200)
    const updated = await jsonBody<{ profile: ProfileSummary }>(update)
    expect(updated.profile).toMatchObject({
      displayName: 'Sara Updated',
      cardNumber: '6037991234567890',
    })

    const duplicate = await api(
      '/api/me',
      { method: 'PATCH', body: JSON.stringify({ displayName: 'sara updated' }) },
      nima.profileToken,
    )
    expect(duplicate.status).toBe(409)
    expect((await errorOf(duplicate)).code).toBe('NAME_TAKEN')

    const sameName = await api(
      '/api/me',
      { method: 'PATCH', body: JSON.stringify({ displayName: 'Sara Updated' }) },
      sara.profileToken,
    )
    expect(sameName.status).toBe(200)

    const clear = await api(
      '/api/me',
      { method: 'PATCH', body: JSON.stringify({ cardNumber: '' }) },
      sara.profileToken,
    )
    expect(clear.status).toBe(200)
    expect((await jsonBody<{ profile: ProfileSummary }>(clear)).profile.cardNumber).toBeNull()

    const invalidCard = await api(
      '/api/me',
      { method: 'PATCH', body: JSON.stringify({ cardNumber: '1234' }) },
      sara.profileToken,
    )
    expect(invalidCard.status).toBe(400)

    const empty = await api('/api/me', { method: 'PATCH', body: '{}' }, sara.profileToken)
    expect(empty.status).toBe(400)
  })

  it('changes the PIN, rotates the profile token and invalidates the old token and PIN', async () => {
    const deviceToken = await unlock()
    const created = await createProfile(deviceToken, 'Sara', '1234')

    const wrong = await api(
      '/api/me/pin',
      {
        method: 'POST',
        headers: { 'cf-connecting-ip': '198.51.100.60' },
        body: JSON.stringify({ currentPin: '0000', newPin: '123456' }),
      },
      created.profileToken,
    )
    expect(wrong.status).toBe(401)
    expect((await errorOf(wrong)).code).toBe('INVALID_PIN')

    const changed = await api(
      '/api/me/pin',
      {
        method: 'POST',
        headers: { 'cf-connecting-ip': '198.51.100.61' },
        body: JSON.stringify({ currentPin: '1234', newPin: '123456' }),
      },
      created.profileToken,
    )
    expect(changed.status).toBe(200)
    const { profileToken: newToken } = await jsonBody<{ profileToken: string }>(changed)
    expect(typeof newToken).toBe('string')
    expect(newToken).not.toBe(created.profileToken)

    const oldTokenRejected = await api(
      '/api/me',
      { method: 'PATCH', body: JSON.stringify({ displayName: 'Sara' }) },
      created.profileToken,
    )
    expect(oldTokenRejected.status).toBe(401)

    const newTokenWorks = await api(
      '/api/me',
      { method: 'PATCH', body: JSON.stringify({ displayName: 'Sara' }) },
      newToken,
    )
    expect(newTokenWorks.status).toBe(200)

    const oldPin = await api(
      `/api/profiles/${created.profile.id}/pin`,
      {
        method: 'POST',
        headers: { 'cf-connecting-ip': '198.51.100.62' },
        body: JSON.stringify({ pin: '1234' }),
      },
      deviceToken,
    )
    expect(oldPin.status).toBe(401)

    const newPin = await api(
      `/api/profiles/${created.profile.id}/pin`,
      {
        method: 'POST',
        headers: { 'cf-connecting-ip': '198.51.100.63' },
        body: JSON.stringify({ pin: '123456' }),
      },
      deviceToken,
    )
    expect(newPin.status).toBe(200)
  })
})

describe('avatars', () => {
  const bytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3, 4])

  it('uploads and fetches an avatar with device or profile auth', async () => {
    const deviceToken = await unlock()
    const created = await createProfile(deviceToken, 'Sara')

    const upload = await api(
      '/api/me/avatar',
      {
        method: 'PUT',
        headers: { 'Content-Type': 'image/png' },
        body: bytes,
      },
      created.profileToken,
    )
    expect(upload.status).toBe(200)
    const uploaded = await jsonBody<AvatarUploadResponse>(upload)
    expect(uploaded.hasAvatar).toBe(true)
    expect(typeof uploaded.updatedAt).toBe('string')

    for (const token of [deviceToken, created.profileToken]) {
      const fetched = await api(`/api/profiles/${created.profile.id}/avatar`, {}, token)
      expect(fetched.status).toBe(200)
      expect(fetched.headers.get('content-type')).toBe('image/png')
      expect(fetched.headers.get('cache-control')).toBe('private, no-store')
      expect(new Uint8Array(await fetched.arrayBuffer())).toEqual(bytes)
    }

    const noAuth = await api(`/api/profiles/${created.profile.id}/avatar`)
    expect(noAuth.status).toBe(401)

    const list = await listProfiles(deviceToken)
    expect(list.profiles.find((profile) => profile.id === created.profile.id)?.hasAvatar).toBe(true)
  })

  it('rejects wrong content types, oversized and empty bodies', async () => {
    const deviceToken = await unlock()
    const created = await createProfile(deviceToken, 'Sara')
    const put = (body: BodyInit, contentType: string) =>
      api(
        '/api/me/avatar',
        { method: 'PUT', headers: { 'Content-Type': contentType }, body },
        created.profileToken,
      )

    const gif = await put(new Uint8Array([1, 2]), 'image/gif')
    expect(gif.status).toBe(415)
    expect((await errorOf(gif)).code).toBe('UNSUPPORTED_MEDIA_TYPE')

    const tooBig = await put(new Uint8Array(1_000_001), 'image/png')
    expect(tooBig.status).toBe(413)
    expect((await errorOf(tooBig)).code).toBe('PAYLOAD_TOO_LARGE')

    const empty = await put(new Uint8Array(0), 'image/png')
    expect(empty.status).toBe(400)
  })

  it('returns 404 when the profile has no avatar or does not exist', async () => {
    const deviceToken = await unlock()
    const created = await createProfile(deviceToken, 'Sara')
    const none = await api(`/api/profiles/${created.profile.id}/avatar`, {}, deviceToken)
    expect(none.status).toBe(404)
    const unknown = await api('/api/profiles/unknown/avatar', {}, deviceToken)
    expect(unknown.status).toBe(404)
  })
})

describe('removed profiles', () => {
  it('hides removed profiles, revokes access and allows reusing their name', async () => {
    const deviceToken = await unlock()
    const created = await createProfile(deviceToken, 'Sara', '1234')
    const id = created.profile.id
    const avatarUpload = await api(
      '/api/me/avatar',
      { method: 'PUT', headers: { 'Content-Type': 'image/png' }, body: new Uint8Array([1, 2]) },
      created.profileToken,
    )
    expect(avatarUpload.status).toBe(200)

    await env.DB.prepare(
      `UPDATE profiles SET removed_at = ?, card_number = NULL, avatar_key = NULL, avatar_updated_at = NULL, pin_salt = '', pin_hash = '' WHERE id = ?`,
    )
      .bind(new Date().toISOString(), id)
      .run()

    const list = await listProfiles(deviceToken)
    expect(list.profiles.find((profile) => profile.id === id)).toBeUndefined()

    const pin = await api(
      `/api/profiles/${id}/pin`,
      {
        method: 'POST',
        headers: { 'cf-connecting-ip': '198.51.100.70' },
        body: JSON.stringify({ pin: '1234' }),
      },
      deviceToken,
    )
    expect(pin.status).toBe(404)

    const avatar = await api(`/api/profiles/${id}/avatar`, {}, deviceToken)
    expect(avatar.status).toBe(404)

    const oldToken = await api(
      '/api/me',
      { method: 'PATCH', body: JSON.stringify({ displayName: 'Sara' }) },
      created.profileToken,
    )
    expect(oldToken.status).toBe(401)

    const reuse = await createProfile(deviceToken, 'sara', '5555')
    expect(reuse.profile.displayName).toBe('sara')
    expect(reuse.profile.id).not.toBe(id)
  })
})
