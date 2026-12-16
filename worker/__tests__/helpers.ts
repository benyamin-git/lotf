import { env } from 'cloudflare:workers'
import { SELF } from 'cloudflare:test'
import { expect } from 'vitest'
import type {
  ApiErrorBody,
  AuthProfileResponse,
  ProfilesResponse,
  UnlockResponse,
} from '../../shared/types'

export const GROUP_CODE = 'test-group-code'

export async function api(path: string, init: RequestInit = {}, token?: string): Promise<Response> {
  const headers = new Headers(init.headers)
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }
  return SELF.fetch(`https://lotf.test${path}`, { ...init, headers })
}

export async function jsonBody<T>(response: Response): Promise<T> {
  return (await response.json()) as T
}

export async function errorOf(response: Response): Promise<{ code: string; message: string }> {
  const body = await jsonBody<ApiErrorBody>(response)
  return body.error
}

export async function resetDb(): Promise<void> {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM transactions'),
    env.DB.prepare('DELETE FROM requests'),
    env.DB.prepare('DELETE FROM rate_limits'),
    env.DB.prepare('DELETE FROM avatar_chunks'),
    env.DB.prepare('DELETE FROM avatars'),
    env.DB.prepare('DELETE FROM profiles'),
  ])
}

export async function unlock(code = GROUP_CODE, ip = '203.0.113.10'): Promise<string> {
  const response = await api('/api/auth/unlock', {
    method: 'POST',
    headers: { 'cf-connecting-ip': ip },
    body: JSON.stringify({ code }),
  })
  expect(response.status).toBe(200)
  return (await jsonBody<UnlockResponse>(response)).deviceToken
}

export async function createProfile(
  deviceToken: string,
  displayName: string,
  pin = '1234',
  extra: Record<string, unknown> = {},
): Promise<AuthProfileResponse> {
  const response = await api(
    '/api/profiles',
    {
      method: 'POST',
      body: JSON.stringify({ displayName, pin, ...extra }),
    },
    deviceToken,
  )
  expect(response.status).toBe(201)
  return jsonBody<AuthProfileResponse>(response)
}

export async function listProfiles(deviceToken: string): Promise<ProfilesResponse> {
  const response = await api('/api/profiles', {}, deviceToken)
  expect(response.status).toBe(200)
  return jsonBody<ProfilesResponse>(response)
}
