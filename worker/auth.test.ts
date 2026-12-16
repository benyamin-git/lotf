// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  constantTimeEqual,
  hashPin,
  issueDeviceToken,
  issueProfileToken,
  verifyDeviceToken,
  verifyPin,
  verifyProfileToken,
} from './auth'

const env = { GROUP_CODE: 'test-group-code-long-enough' }

function decodePayload(token: string): Record<string, unknown> {
  const [payload] = token.split('.')
  const padded =
    payload!.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (payload!.length % 4)) % 4)
  return JSON.parse(Buffer.from(padded, 'base64').toString('utf8')) as Record<string, unknown>
}

function bytesToBase64Url(bytes: ArrayBuffer | Uint8Array): string {
  return Buffer.from(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes))
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}

async function sha256Base64Url(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return bytesToBase64Url(digest)
}

describe('constantTimeEqual', () => {
  it('compares equal and unequal strings including unicode', () => {
    expect(constantTimeEqual('lotf', 'lotf')).toBe(true)
    expect(constantTimeEqual('lotf', 'lotg')).toBe(false)
    expect(constantTimeEqual('lotf', 'lotf-longer')).toBe(false)
    expect(constantTimeEqual('سلام', 'سلام')).toBe(true)
    expect(constantTimeEqual('', '')).toBe(true)
    expect(constantTimeEqual('', 'a')).toBe(false)
  })
})

describe('device tokens', () => {
  it('issues a verifiable device token with d/iat/rnd payload', async () => {
    const token = await issueDeviceToken(env)
    expect(token.split('.')).toHaveLength(2)
    const payload = decodePayload(token)
    expect(payload.t).toBe('d')
    expect(typeof payload.iat).toBe('number')
    expect(typeof payload.rnd).toBe('string')
    expect((payload.rnd as string).length).toBeGreaterThan(8)
    await expect(verifyDeviceToken(env, token)).resolves.toBe(true)
  })

  it('uses randomness so two tokens differ', async () => {
    const a = await issueDeviceToken(env)
    const b = await issueDeviceToken(env)
    expect(a).not.toBe(b)
  })

  it('rejects tokens under a rotated group code or tampered payload/signature', async () => {
    const token = await issueDeviceToken(env)
    const [payload, signature] = token.split('.') as [string, string]
    await expect(verifyDeviceToken({ GROUP_CODE: 'rotated-code' }, token)).resolves.toBe(false)
    await expect(verifyDeviceToken(env, `${payload}.${signature.slice(0, -2)}xx`)).resolves.toBe(
      false,
    )
    const tampered = `${payload.slice(0, -1)}${payload.endsWith('A') ? 'B' : 'A'}.${signature}`
    await expect(verifyDeviceToken(env, tampered)).resolves.toBe(false)
    await expect(verifyDeviceToken(env, `x${payload}.${signature}`)).resolves.toBe(false)
  })

  it('rejects malformed tokens', async () => {
    for (const malformed of ['', 'abc', 'a.b', '.', 'a.b.c', '!!!.!!!']) {
      await expect(verifyDeviceToken(env, malformed)).resolves.toBe(false)
      await expect(verifyProfileToken(env, malformed)).resolves.toBeNull()
    }
  })
})

describe('profile tokens', () => {
  it('round-trips profileId and pinVersion', async () => {
    const token = await issueProfileToken(env, 'profile-1', 3)
    const payload = decodePayload(token)
    expect(payload).toMatchObject({ t: 'p', sub: 'profile-1', pv: 3 })
    expect(typeof payload.iat).toBe('number')
    expect(typeof payload.rnd).toBe('string')
    await expect(verifyProfileToken(env, token)).resolves.toEqual({
      profileId: 'profile-1',
      pinVersion: 3,
    })
  })

  it('rejects a device token, a rotated group code and a tampered version', async () => {
    const device = await issueDeviceToken(env)
    await expect(verifyProfileToken(env, device)).resolves.toBeNull()
    const profile = await issueProfileToken(env, 'profile-1', 1)
    await expect(verifyProfileToken({ GROUP_CODE: 'rotated' }, profile)).resolves.toBeNull()
    const [, signature] = profile.split('.') as [string, string]
    const forgedPayload = bytesToBase64Url(
      new TextEncoder().encode(
        JSON.stringify({ t: 'p', sub: 'profile-2', pv: 1, iat: 1, rnd: 'x' }),
      ),
    )
    await expect(verifyProfileToken(env, `${forgedPayload}.${signature}`)).resolves.toBeNull()
  })
})

describe('PIN hashing', () => {
  it('hashes salt:pin with SHA-256 and verifies the correct PIN', async () => {
    const { salt, hash } = await hashPin('1234')
    expect(Buffer.from(salt, 'base64url')).toHaveLength(16)
    expect(hash).toBe(await sha256Base64Url(`${salt}:1234`))
    await expect(verifyPin('1234', salt, hash)).resolves.toBe(true)
    await expect(verifyPin('4321', salt, hash)).resolves.toBe(false)
    await expect(verifyPin('12345', salt, hash)).resolves.toBe(false)
  })

  it('salts each hash and accepts 4–6 digit PINs only', async () => {
    const first = await hashPin('123456')
    const second = await hashPin('123456')
    expect(first.salt).not.toBe(second.salt)
    expect(first.hash).not.toBe(second.hash)
    await expect(verifyPin('123456', first.salt, first.hash)).resolves.toBe(true)
    await expect(hashPin('123')).rejects.toThrow()
    await expect(hashPin('1234567')).rejects.toThrow()
    await expect(hashPin('12a4')).rejects.toThrow()
  })
})
