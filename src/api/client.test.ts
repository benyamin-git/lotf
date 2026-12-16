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

  it('patches profile fields and uploads small avatar blobs as JSON', async () => {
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

  it('retries avatar uploads after transient network failures', async () => {
    vi.useFakeTimers()
    try {
      const fetchMock = vi
        .fn()
        .mockRejectedValueOnce(new TypeError('Failed to fetch'))
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ hasAvatar: true, updatedAt: 'now' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        )
      vi.stubGlobal('fetch', fetchMock)
      const blob = new Blob([new Uint8Array([1, 2, 3])], { type: 'image/webp' })
      const upload = uploadAvatar('https://lotf.example', 'profile-token', blob)
      await vi.runAllTimersAsync()
      await expect(upload).resolves.toEqual({ hasAvatar: true, updatedAt: 'now' })
      expect(fetchMock).toHaveBeenCalledTimes(2)
    } finally {
      vi.useRealTimers()
    }
  })

  it('does not retry avatar uploads after HTTP errors', async () => {
    const fetchMock = mockFetch(415, {
      error: { code: 'UNSUPPORTED_MEDIA_TYPE', message: 'No' },
    })
    vi.stubGlobal('fetch', fetchMock)
    await expect(
      uploadAvatar(
        'https://lotf.example',
        'profile-token',
        new Blob([new Uint8Array([1, 2, 3])], { type: 'image/gif' }),
      ),
    ).rejects.toMatchObject({ status: 415, code: 'UNSUPPORTED_MEDIA_TYPE' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('uploads larger avatars in small chunks and completes', async () => {
    const bytes = new Uint8Array(5000)
    for (let index = 0; index < bytes.length; index += 1) bytes[index] = index % 251
    let binary = ''
    for (const byte of bytes) binary += String.fromCharCode(byte)
    const expectedBase64 = btoa(binary)
    const totalChunks = Math.ceil(expectedBase64.length / 2048)
    const calls: Array<{ url: string; init: RequestInit }> = []
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      const requestInit = init ?? {}
      calls.push({ url, init: requestInit })
      if (url.endsWith('/api/me/avatar/complete')) {
        return new Response(JSON.stringify({ hasAvatar: true, updatedAt: 'now' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    })
    vi.stubGlobal('fetch', fetchMock)
    const result = await uploadAvatar(
      'https://lotf.example',
      'profile-token',
      new Blob([bytes], { type: 'image/webp' }),
    )
    expect(result).toEqual({ hasAvatar: true, updatedAt: 'now' })
    expect(totalChunks).toBeGreaterThan(1)
    expect(calls.length).toBe(totalChunks + 1)
    const uploadIds = new Set<string>()
    let joined = ''
    for (let index = 0; index < totalChunks; index += 1) {
      const call = calls[index] as { url: string; init: RequestInit }
      expect(call.url).toBe('https://lotf.example/api/me/avatar/chunk')
      expect(call.init.method).toBe('POST')
      const body = JSON.parse(call.init.body as string) as {
        uploadId: string
        index: number
        totalChunks: number
        contentType: string
        dataBase64: string
      }
      expect(body.index).toBe(index)
      expect(body.totalChunks).toBe(totalChunks)
      expect(body.contentType).toBe('image/webp')
      expect(body.dataBase64.length).toBeLessThanOrEqual(2048)
      uploadIds.add(body.uploadId)
      joined += body.dataBase64
    }
    expect(joined).toBe(expectedBase64)
    expect(uploadIds.size).toBe(1)
    const completeCall = calls[totalChunks] as { url: string; init: RequestInit }
    expect(completeCall.url).toBe('https://lotf.example/api/me/avatar/complete')
    expect(JSON.parse(completeCall.init.body as string)).toEqual({
      uploadId: [...uploadIds][0],
      totalChunks,
      contentType: 'image/webp',
    })
    expect(fetchMock).toHaveBeenCalledTimes(totalChunks + 1)
  })
})
