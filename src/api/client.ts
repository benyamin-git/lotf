import { AVATAR_CHUNK_CHARS, AVATAR_MAX_CHUNKS } from '../../shared/avatar'
import type {
  AcceptRequestResponse,
  ApiErrorBody,
  AuthProfileResponse,
  AvatarUploadResponse,
  HistoryResponse,
  HomeResponse,
  OkResponse,
  PeopleResponse,
  ProfileDetailResponse,
  ProfilesResponse,
  RequestResponse,
  TransactionResponse,
  UnlockResponse,
  UpdateMeResponse,
} from '../../shared/types'

export class ApiError extends Error {
  status: number
  code: string

  constructor(status: number, code: string, message?: string) {
    super(message ?? code)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

export function normalizeServerUrl(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    return null
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
  const localHost = url.hostname === 'localhost' || url.hostname === '127.0.0.1'
  if (url.protocol === 'http:' && !localHost) return null
  if (url.username || url.password || url.search || url.hash) return null
  const path = url.pathname.replace(/\/+$/, '')
  return `${url.protocol}//${url.host}${path}`
}

async function parseError(response: Response): Promise<ApiError> {
  let code = 'HTTP_ERROR'
  let message = response.statusText || `Request failed with status ${response.status}`
  try {
    const data = (await response.json()) as Partial<ApiErrorBody>
    if (data.error?.code) {
      code = data.error.code
      message = data.error.message || message
    }
  } catch {
    // Non-JSON error body.
  }
  return new ApiError(response.status, code, message)
}

interface RequestOptions {
  method?: string
  token?: string
  body?: unknown
}

async function request<T>(
  serverUrl: string,
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const headers = new Headers()
  headers.set('Accept', 'application/json')
  if (options.token) headers.set('Authorization', `Bearer ${options.token}`)
  let body: string | undefined
  if (options.body !== undefined) {
    headers.set('Content-Type', 'application/json')
    body = JSON.stringify(options.body)
  }
  let response: Response
  try {
    response = await fetch(`${serverUrl}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body,
    })
  } catch (error) {
    throw new ApiError(0, 'NETWORK_ERROR', error instanceof Error ? error.message : 'Network error')
  }
  if (!response.ok) throw await parseError(response)
  try {
    return (await response.json()) as T
  } catch {
    throw new ApiError(response.status, 'INVALID_RESPONSE', 'Invalid server response')
  }
}

export interface CreateProfileBody {
  displayName: string
  pin: string
  cardNumber?: string | null
}

export interface CreateTransactionBody {
  fromProfileId: string
  toProfileId: string
  amount: number
  note?: string
  reversesTransactionId?: string
}

export interface CreateRequestBody {
  fromProfileId: string
  amount: number
  note?: string
}

export interface UpdateMeBody {
  displayName?: string
  cardNumber?: string | null
}

export interface ChangePinBody {
  currentPin: string
  newPin: string
}

export function unlockServer(serverUrl: string, code: string): Promise<UnlockResponse> {
  return request<UnlockResponse>(serverUrl, '/api/auth/unlock', {
    method: 'POST',
    body: { code },
  })
}

export function listProfiles(serverUrl: string, deviceToken: string): Promise<ProfilesResponse> {
  return request<ProfilesResponse>(serverUrl, '/api/profiles', { token: deviceToken })
}

export function createProfile(
  serverUrl: string,
  deviceToken: string,
  body: CreateProfileBody,
): Promise<AuthProfileResponse> {
  return request<AuthProfileResponse>(serverUrl, '/api/profiles', {
    method: 'POST',
    token: deviceToken,
    body,
  })
}

export function unlockProfile(
  serverUrl: string,
  deviceToken: string,
  profileId: string,
  pin: string,
): Promise<AuthProfileResponse> {
  return request<AuthProfileResponse>(
    serverUrl,
    `/api/profiles/${encodeURIComponent(profileId)}/pin`,
    { method: 'POST', token: deviceToken, body: { pin } },
  )
}

export function fetchHome(serverUrl: string, profileToken: string): Promise<HomeResponse> {
  return request<HomeResponse>(serverUrl, '/api/home', { token: profileToken })
}

export function fetchPeople(serverUrl: string, profileToken: string): Promise<PeopleResponse> {
  return request<PeopleResponse>(serverUrl, '/api/people', { token: profileToken })
}

export function fetchProfile(
  serverUrl: string,
  profileToken: string,
  profileId: string,
): Promise<ProfileDetailResponse> {
  return request<ProfileDetailResponse>(
    serverUrl,
    `/api/profiles/${encodeURIComponent(profileId)}`,
    { token: profileToken },
  )
}

export function fetchHistory(serverUrl: string, profileToken: string): Promise<HistoryResponse> {
  return request<HistoryResponse>(serverUrl, '/api/history', { token: profileToken })
}

export function createTransaction(
  serverUrl: string,
  profileToken: string,
  body: CreateTransactionBody,
): Promise<TransactionResponse> {
  return request<TransactionResponse>(serverUrl, '/api/transactions', {
    method: 'POST',
    token: profileToken,
    body,
  })
}

export function confirmTransaction(
  serverUrl: string,
  profileToken: string,
  id: string,
): Promise<TransactionResponse> {
  return request<TransactionResponse>(
    serverUrl,
    `/api/transactions/${encodeURIComponent(id)}/confirm`,
    { method: 'POST', token: profileToken },
  )
}

export function declineTransaction(
  serverUrl: string,
  profileToken: string,
  id: string,
): Promise<OkResponse> {
  return request<OkResponse>(serverUrl, `/api/transactions/${encodeURIComponent(id)}/decline`, {
    method: 'POST',
    token: profileToken,
  })
}

export function cancelTransaction(
  serverUrl: string,
  profileToken: string,
  id: string,
): Promise<OkResponse> {
  return request<OkResponse>(serverUrl, `/api/transactions/${encodeURIComponent(id)}/cancel`, {
    method: 'POST',
    token: profileToken,
  })
}

export function createRequest(
  serverUrl: string,
  profileToken: string,
  body: CreateRequestBody,
): Promise<RequestResponse> {
  return request<RequestResponse>(serverUrl, '/api/requests', {
    method: 'POST',
    token: profileToken,
    body,
  })
}

export function acceptRequest(
  serverUrl: string,
  profileToken: string,
  id: string,
): Promise<AcceptRequestResponse> {
  return request<AcceptRequestResponse>(
    serverUrl,
    `/api/requests/${encodeURIComponent(id)}/accept`,
    { method: 'POST', token: profileToken },
  )
}

export function declineRequest(
  serverUrl: string,
  profileToken: string,
  id: string,
): Promise<OkResponse> {
  return request<OkResponse>(serverUrl, `/api/requests/${encodeURIComponent(id)}/decline`, {
    method: 'POST',
    token: profileToken,
  })
}

export function cancelRequest(
  serverUrl: string,
  profileToken: string,
  id: string,
): Promise<OkResponse> {
  return request<OkResponse>(serverUrl, `/api/requests/${encodeURIComponent(id)}/cancel`, {
    method: 'POST',
    token: profileToken,
  })
}

export function updateMe(
  serverUrl: string,
  profileToken: string,
  body: UpdateMeBody,
): Promise<UpdateMeResponse> {
  return request<UpdateMeResponse>(serverUrl, '/api/me', {
    method: 'PATCH',
    token: profileToken,
    body,
  })
}

export function changeProfilePin(
  serverUrl: string,
  profileToken: string,
  body: ChangePinBody,
): Promise<{ profileToken: string }> {
  return request<{ profileToken: string }>(serverUrl, '/api/me/pin', {
    method: 'POST',
    token: profileToken,
    body,
  })
}

async function blobToBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  const chunk = 0x8000
  for (let offset = 0; offset < bytes.length; offset += chunk) {
    for (const byte of bytes.subarray(offset, offset + chunk)) {
      binary += String.fromCharCode(byte)
    }
  }
  return btoa(binary)
}

const AVATAR_REQUEST_TIMEOUT_MS = 4000
const AVATAR_REQUEST_ATTEMPTS = 5
const AVATAR_RETRY_BASE_MS = 300

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function createUploadId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `upload-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`
}

function avatarRequestSignal(): AbortSignal | undefined {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return AbortSignal.timeout(AVATAR_REQUEST_TIMEOUT_MS)
  }
  return undefined
}

async function postAvatarJson<T>(
  serverUrl: string,
  path: string,
  profileToken: string,
  body: unknown,
): Promise<T> {
  let lastError: unknown
  for (let attempt = 1; attempt <= AVATAR_REQUEST_ATTEMPTS; attempt += 1) {
    let response: Response
    try {
      response = await fetch(`${serverUrl}${path}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${profileToken}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(body),
        signal: avatarRequestSignal(),
      })
    } catch (error) {
      lastError = error
      if (attempt < AVATAR_REQUEST_ATTEMPTS) {
        await sleep(AVATAR_RETRY_BASE_MS * 2 ** (attempt - 1))
      }
      continue
    }
    if (!response.ok) {
      const error = await parseError(response)
      if (response.status < 500 || attempt === AVATAR_REQUEST_ATTEMPTS) throw error
      lastError = error
      await sleep(AVATAR_RETRY_BASE_MS * 2 ** (attempt - 1))
      continue
    }
    try {
      return (await response.json()) as T
    } catch {
      throw new ApiError(response.status, 'INVALID_RESPONSE', 'Invalid server response')
    }
  }
  if (lastError instanceof ApiError) throw lastError
  throw new ApiError(
    0,
    'NETWORK_ERROR',
    lastError instanceof Error ? lastError.message : 'Network error',
  )
}

export async function uploadAvatar(
  serverUrl: string,
  profileToken: string,
  blob: Blob,
): Promise<AvatarUploadResponse> {
  const contentType = blob.type || 'image/jpeg'
  const dataBase64 = await blobToBase64(blob)
  if (dataBase64.length <= AVATAR_CHUNK_CHARS) {
    return postAvatarJson<AvatarUploadResponse>(serverUrl, '/api/me/avatar', profileToken, {
      contentType,
      dataBase64,
    })
  }
  const chunks: string[] = []
  for (let offset = 0; offset < dataBase64.length; offset += AVATAR_CHUNK_CHARS) {
    chunks.push(dataBase64.slice(offset, offset + AVATAR_CHUNK_CHARS))
  }
  if (chunks.length > AVATAR_MAX_CHUNKS) {
    throw new ApiError(413, 'PAYLOAD_TOO_LARGE', 'Avatar must be at most 1 MB')
  }
  const uploadId = createUploadId()
  for (let index = 0; index < chunks.length; index += 1) {
    await postAvatarJson<{ ok: true }>(serverUrl, '/api/me/avatar/chunk', profileToken, {
      uploadId,
      index,
      totalChunks: chunks.length,
      contentType,
      dataBase64: chunks[index],
    })
  }
  return postAvatarJson<AvatarUploadResponse>(serverUrl, '/api/me/avatar/complete', profileToken, {
    uploadId,
    totalChunks: chunks.length,
    contentType,
  })
}
