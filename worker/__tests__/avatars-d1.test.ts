import { env } from 'cloudflare:workers'
import { beforeEach, describe, expect, it } from 'vitest'
import app from '../index'

const GROUP_CODE = 'test-group-code'
const dbOnlyEnv = { DB: env.DB, GROUP_CODE }

async function request(path: string, init: RequestInit = {}, token?: string): Promise<Response> {
  const headers = new Headers(init.headers)
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  return app.request(`https://lotf.test${path}`, { ...init, headers }, dbOnlyEnv)
}

async function json<T>(response: Response): Promise<T> {
  return (await response.json()) as T
}

beforeEach(async () => {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM transactions'),
    env.DB.prepare('DELETE FROM requests'),
    env.DB.prepare('DELETE FROM rate_limits'),
    env.DB.prepare('DELETE FROM avatars'),
    env.DB.prepare('DELETE FROM profiles'),
  ])
})

describe('avatars without R2 (D1 fallback)', () => {
  it('uploads, replaces and serves avatars through D1 when R2 is not bound', async () => {
    const unlock = await request('/api/auth/unlock', {
      method: 'POST',
      body: JSON.stringify({ code: GROUP_CODE }),
    })
    expect(unlock.status).toBe(200)
    const { deviceToken } = await json<{ deviceToken: string }>(unlock)

    const createdRes = await request(
      '/api/profiles',
      { method: 'POST', body: JSON.stringify({ displayName: 'Sara', pin: '1234' }) },
      deviceToken,
    )
    expect(createdRes.status).toBe(201)
    const created = await json<{
      profile: { id: string; hasAvatar: boolean }
      profileToken: string
    }>(createdRes)
    const id = created.profile.id

    const firstBytes = new Uint8Array([137, 80, 78, 71, 1, 2, 3, 4])
    const upload = await request(
      '/api/me/avatar',
      {
        method: 'PUT',
        headers: { 'Content-Type': 'image/png' },
        body: firstBytes,
      },
      created.profileToken,
    )
    expect(upload.status).toBe(200)
    expect(await json<{ hasAvatar: boolean }>(upload)).toMatchObject({ hasAvatar: true })

    for (const token of [deviceToken, created.profileToken]) {
      const fetched = await request(`/api/profiles/${id}/avatar`, {}, token)
      expect(fetched.status).toBe(200)
      expect(fetched.headers.get('content-type')).toBe('image/png')
      expect(fetched.headers.get('cache-control')).toBe('private, no-store')
      expect(new Uint8Array(await fetched.arrayBuffer())).toEqual(firstBytes)
    }

    const list = await request('/api/profiles', {}, deviceToken)
    const listed = await json<{ profiles: Array<{ id: string; hasAvatar: boolean }> }>(list)
    expect(listed.profiles.find((profile) => profile.id === id)?.hasAvatar).toBe(true)

    const stored = await env.DB.prepare(
      'SELECT content_type, data_base64 FROM avatars WHERE profile_id = ?',
    )
      .bind(id)
      .first<{ content_type: string; data_base64: string }>()
    expect(stored?.content_type).toBe('image/png')
    expect(typeof stored?.data_base64).toBe('string')

    const secondBytes = new Uint8Array([82, 73, 70, 70, 9, 8, 7])
    const replace = await request(
      '/api/me/avatar',
      {
        method: 'PUT',
        headers: { 'Content-Type': 'image/webp' },
        body: secondBytes,
      },
      created.profileToken,
    )
    expect(replace.status).toBe(200)
    const fetchedReplacement = await request(`/api/profiles/${id}/avatar`, {}, deviceToken)
    expect(fetchedReplacement.status).toBe(200)
    expect(fetchedReplacement.headers.get('content-type')).toBe('image/webp')
    expect(new Uint8Array(await fetchedReplacement.arrayBuffer())).toEqual(secondBytes)

    const count = await env.DB.prepare('SELECT COUNT(*) AS count FROM avatars WHERE profile_id = ?')
      .bind(id)
      .first<{ count: number }>()
    expect(count?.count).toBe(1)
  })

  it('accepts JSON base64 avatar uploads (WebView-friendly POST)', async () => {
    const unlock = await request('/api/auth/unlock', {
      method: 'POST',
      body: JSON.stringify({ code: GROUP_CODE }),
    })
    const { deviceToken } = await json<{ deviceToken: string }>(unlock)
    const created = await json<{ profile: { id: string }; profileToken: string }>(
      await request(
        '/api/profiles',
        { method: 'POST', body: JSON.stringify({ displayName: 'Nima', pin: '1234' }) },
        deviceToken,
      ),
    )
    const id = created.profile.id
    const bytes = new Uint8Array([82, 73, 70, 70, 5, 6, 7, 8])
    const dataBase64 = Buffer.from(bytes).toString('base64')

    const upload = await request(
      '/api/me/avatar',
      {
        method: 'POST',
        body: JSON.stringify({ contentType: 'image/webp', dataBase64 }),
      },
      created.profileToken,
    )
    expect(upload.status).toBe(200)
    expect(await json<{ hasAvatar: boolean }>(upload)).toMatchObject({ hasAvatar: true })

    const fetched = await request(`/api/profiles/${id}/avatar`, {}, deviceToken)
    expect(fetched.status).toBe(200)
    expect(fetched.headers.get('content-type')).toBe('image/webp')
    expect(new Uint8Array(await fetched.arrayBuffer())).toEqual(bytes)

    const badType = await request(
      '/api/me/avatar',
      { method: 'POST', body: JSON.stringify({ contentType: 'image/gif', dataBase64 }) },
      created.profileToken,
    )
    expect(badType.status).toBe(415)

    const badData = await request(
      '/api/me/avatar',
      { method: 'POST', body: JSON.stringify({ contentType: 'image/png', dataBase64: '!!!' }) },
      created.profileToken,
    )
    expect(badData.status).toBe(400)
  })
})
