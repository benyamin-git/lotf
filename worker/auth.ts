import type { Env } from './env'

const encoder = new TextEncoder()
const decoder = new TextDecoder()

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function base64UrlDecode(input: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(input)) return null
  const base64 = input.replace(/-/g, '+').replace(/_/g, '/')
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4)
  try {
    const binary = atob(padded)
    const bytes = new Uint8Array(binary.length)
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index)
    }
    return bytes
  } catch {
    return null
  }
}

function randomBase64Url(length: number): string {
  const bytes = new Uint8Array(length)
  crypto.getRandomValues(bytes)
  return base64UrlEncode(bytes)
}

function encodeJson(value: unknown): string {
  return base64UrlEncode(encoder.encode(JSON.stringify(value)))
}

async function signHmac(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(data))
  return base64UrlEncode(new Uint8Array(signature))
}

async function sha256Base64Url(data: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(data))
  return base64UrlEncode(new Uint8Array(digest))
}

export function constantTimeEqual(a: string, b: string): boolean {
  const aBytes = encoder.encode(a)
  const bBytes = encoder.encode(b)
  const max = Math.max(aBytes.length, bBytes.length)
  let diff = aBytes.length ^ bBytes.length
  for (let index = 0; index < max; index += 1) {
    diff |= (aBytes[index] ?? 0) ^ (bBytes[index] ?? 0)
  }
  return diff === 0
}

async function issueToken(secret: string, payload: unknown): Promise<string> {
  const body = encodeJson(payload)
  return `${body}.${await signHmac(secret, body)}`
}

async function verifySignedToken(secret: string, token: string): Promise<unknown> {
  const parts = token.split('.')
  if (parts.length !== 2) return null
  const [body, signature] = parts as [string, string]
  if (!body || !signature) return null
  const expected = await signHmac(secret, body)
  if (!constantTimeEqual(signature, expected)) return null
  const bytes = base64UrlDecode(body)
  if (!bytes) return null
  try {
    return JSON.parse(decoder.decode(bytes)) as unknown
  } catch {
    return null
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

export async function issueDeviceToken(env: Pick<Env, 'GROUP_CODE'>): Promise<string> {
  return issueToken(env.GROUP_CODE, {
    t: 'd',
    iat: Date.now(),
    rnd: randomBase64Url(16),
  })
}

export async function verifyDeviceToken(
  env: Pick<Env, 'GROUP_CODE'>,
  token: string,
): Promise<boolean> {
  const payload = await verifySignedToken(env.GROUP_CODE, token)
  if (!isRecord(payload)) return false
  return (
    payload.t === 'd' &&
    typeof payload.iat === 'number' &&
    typeof payload.rnd === 'string' &&
    payload.rnd.length > 0
  )
}

export async function issueProfileToken(
  env: Pick<Env, 'GROUP_CODE'>,
  profileId: string,
  pinVersion: number,
): Promise<string> {
  return issueToken(`${env.GROUP_CODE}:profile`, {
    t: 'p',
    sub: profileId,
    pv: pinVersion,
    iat: Date.now(),
    rnd: randomBase64Url(16),
  })
}

export async function verifyProfileToken(
  env: Pick<Env, 'GROUP_CODE'>,
  token: string,
): Promise<{ profileId: string; pinVersion: number } | null> {
  const payload = await verifySignedToken(`${env.GROUP_CODE}:profile`, token)
  if (!isRecord(payload)) return null
  if (
    payload.t !== 'p' ||
    typeof payload.sub !== 'string' ||
    payload.sub.length === 0 ||
    typeof payload.pv !== 'number' ||
    !Number.isInteger(payload.pv)
  ) {
    return null
  }
  return { profileId: payload.sub, pinVersion: payload.pv }
}

export async function hashPin(pin: string): Promise<{ salt: string; hash: string }> {
  if (!/^\d{4,6}$/.test(pin)) throw new Error('PIN must be 4–6 digits')
  const saltBytes = new Uint8Array(16)
  crypto.getRandomValues(saltBytes)
  const salt = base64UrlEncode(saltBytes)
  const hash = await sha256Base64Url(`${salt}:${pin}`)
  return { salt, hash }
}

export async function verifyPin(pin: string, salt: string, hash: string): Promise<boolean> {
  if (!/^\d{4,6}$/.test(pin) || !salt || !hash) return false
  const computed = await sha256Base64Url(`${salt}:${pin}`)
  return constantTimeEqual(computed, hash)
}
