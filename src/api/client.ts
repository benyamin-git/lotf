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

export async function uploadAvatar(
  serverUrl: string,
  profileToken: string,
  blob: Blob,
): Promise<AvatarUploadResponse> {
  let response: Response
  try {
    response = await fetch(`${serverUrl}/api/me/avatar`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${profileToken}`,
        'Content-Type': blob.type || 'image/jpeg',
        Accept: 'application/json',
      },
      body: blob,
    })
  } catch (error) {
    throw new ApiError(0, 'NETWORK_ERROR', error instanceof Error ? error.message : 'Network error')
  }
  if (!response.ok) throw await parseError(response)
  try {
    return (await response.json()) as AvatarUploadResponse
  } catch {
    throw new ApiError(response.status, 'INVALID_RESPONSE', 'Invalid server response')
  }
}
