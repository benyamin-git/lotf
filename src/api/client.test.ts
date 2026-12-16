import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ApiError,
  createTransaction,
  fetchHome,
  listProfiles,
  normalizeServerUrl,
  unlockServer,
  updateMe,
  uploadAvatar,
} from './client'

function mockFetch(status: number, body: unknown, headers: Record<string, string> = {}) {
  return vi.fn().mockResolvedValue(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json', ...headers },
    }),
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('normalizeServerUrl', () => {
  it('normalizes https URLs and trims trailing slashes', () => {
    expect(normalizeServerUrl('  https://lotf-api.example.workers.dev/  ')).toBe(
      'https://lotf-api.example.workers.dev',
    )
    expect(normalizeServerUrl('https://example.com/base///')).toBe('https://example.com/base')
    expect(normalizeServerUrl('https://example.com:8443/path')).toBe(
      'https://example.com:8443/path',
    )
  })

  it('allows http only for localhost and 127.0.0.1', () => {
    expect(normalizeServerUrl('http://localhost:7415')).toBe('http://localhost:7415')
    expect(normalizeServerUrl('http://127.0.0.1:7414/')).toBe('http://127.0.0.1:7414')
    expect(normalizeServerUrl('http://192.168.1.10:7414')).toBeNull()
    expect(normalizeServerUrl('http://example.com')).toBeNull()
  })

  it('rejects invalid, credentialed, query, hash and non-http URLs', () => {
    expect(normalizeServerUrl('')).toBeNull()
    expect(normalizeServerUrl('not a url')).toBeNull()
    expect(normalizeServerUrl('ftp://example.com')).toBeNull()
    expect(normalizeServerUrl('https://user:pass@example.com')).toBeNull()
    expect(normalizeServerUrl('https://example.com/?x=1')).toBeNull()
    expect(normalizeServerUrl('https://example.com/#hash')).toBeNull()
    expect(normalizeServerUrl('javascript:alert(1)')).toBeNull()
  })
})

describe('request helpers and error mapping', () => {
  it('unlocks with POST JSON and no auth header', async () => {
    const fetchMock = mockFetch(200, { deviceToken: 'device-token' })
    vi.stubGlobal('fetch', fetchMock)
    const result = await unlockServer('https://lotf.example', 'group-code')
    expect(result).toEqual({ deviceToken: 'device-token' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://lotf.example/api/auth/unlock')
    expect(init.method).toBe('POST')
    expect(new Headers(init.headers).get('Authorization')).toBeNull()
    expect(new Headers(init.headers).get('Content-Type')).toBe('application/json')
    expect(init.body).toBe(JSON.stringify({ code: 'group-code' }))
  })

  it('sends the bearer token and encodes path ids', async () => {
    const fetchMock = mockFetch(200, { transactions: [] })
    vi.stubGlobal('fetch', fetchMock)
    await fetchHome('https://lotf.example', 'profile-token')
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://lotf.example/api/home')
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer profile-token')

    const fetchSecond = mockFetch(200, { profiles: [] })
    vi.stubGlobal('fetch', fetchSecond)
    await listProfiles('https://lotf.example', 'device-token')
    const [listUrl, listInit] = fetchSecond.mock.calls[0] as [string, RequestInit]
    expect(listUrl).toBe('https://lotf.example/api/profiles')
    expect(new Headers(listInit.headers).get('Authorization')).toBe('Bearer device-token')

    const fetchThird = mockFetch(200, { transaction: {} })
    vi.stubGlobal('fetch', fetchThird)
    await createTransaction('https://lotf.example', 'profile-token', {
      fromProfileId: 'a',
      toProfileId: 'b',
      amount: 10,
      note: 'hi',
    })
    const [txUrl, txInit] = fetchThird.mock.calls[0] as [string, RequestInit]
    expect(txUrl).toBe('https://lotf.example/api/transactions')
    expect(txInit.method).toBe('POST')
    expect(JSON.parse(txInit.body as string)).toEqual({
      fromProfileId: 'a',
      toProfileId: 'b',
      amount: 10,
      note: 'hi',
    })
  })

  it('maps JSON API errors to ApiError with status and code', async () => {
    vi.stubGlobal(
      'fetch',
      mockFetch(401, { error: { code: 'INVALID_PIN', message: 'Incorrect PIN' } }),
    )
    await expect(listProfiles('https://lotf.example', 'bad')).rejects.toMatchObject({
      name: 'ApiError',
      status: 401,
      code: 'INVALID_PIN',
      message: 'Incorrect PIN',
    })
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('gateway timeout', { status: 504 })),
    )
    const error = await listProfiles('https://lotf.example', 'bad').catch((caught) => caught)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 504, code: 'HTTP_ERROR' })
  })

  it('maps network failures to status 0 NETWORK_ERROR', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    const error = await listProfiles('https://lotf.example', 'token').catch((caught) => caught)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 0, code: 'NETWORK_ERROR' })
  })

  it('patches profile fields and uploads avatar blobs with raw body', async () => {
    const patchFetch = mockFetch(200, { profile: { id: 'p1' } })
    vi.stubGlobal('fetch', patchFetch)
    await updateMe('https://lotf.example', 'profile-token', { displayName: 'Sara' })
    const [url, init] = patchFetch.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://lotf.example/api/me')
    expect(init.method).toBe('PATCH')
    expect(JSON.parse(init.body as string)).toEqual({ displayName: 'Sara' })

    const uploadFetch = mockFetch(200, { hasAvatar: true, updatedAt: 'now' })
    vi.stubGlobal('fetch', uploadFetch)
    const blob = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/webp' })
    await uploadAvatar('https://lotf.example', 'profile-token', blob)
    const [avatarUrl, avatarInit] = uploadFetch.mock.calls[0] as [string, RequestInit]
    expect(avatarUrl).toBe('https://lotf.example/api/me/avatar')
    expect(avatarInit.method).toBe('POST')
    const headers = new Headers(avatarInit.headers)
    expect(headers.get('Authorization')).toBe('Bearer profile-token')
    expect(headers.get('Content-Type')).toBe('application/json')
    expect(JSON.parse(avatarInit.body as string)).toEqual({
      contentType: 'image/webp',
      dataBase64: 'AQID',
    })
  })
})
