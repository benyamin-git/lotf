type Listener = () => void

const avatarUrlCache = new Map<string, string>()
const pendingLoads = new Map<string, Promise<string | null>>()
const listeners = new Set<Listener>()
let revision = 0

export function subscribeAvatarCache(listener: Listener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function getAvatarCacheRevision(): number {
  return revision
}

function notify(): void {
  revision += 1
  for (const listener of listeners) listener()
}

export function getAvatarUrl(serverUrl: string, profileId: string): string | null {
  return avatarUrlCache.get(`${serverUrl}|${profileId}`) ?? null
}

export function invalidateAvatarCache(profileId?: string): void {
  let changed = false
  for (const [key, url] of avatarUrlCache) {
    if (!profileId || key.endsWith(`|${profileId}`)) {
      if (typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(url)
      avatarUrlCache.delete(key)
      changed = true
    }
  }
  if (changed) notify()
}

export function loadAvatar(
  serverUrl: string,
  profileId: string,
  token: string,
): Promise<string | null> {
  const key = `${serverUrl}|${profileId}`
  const cached = avatarUrlCache.get(key)
  if (cached) return Promise.resolve(cached)
  const pending = pendingLoads.get(key)
  if (pending) return pending
  const request = (async () => {
    try {
      const response = await fetch(
        `${serverUrl}/api/profiles/${encodeURIComponent(profileId)}/avatar`,
        { headers: { Authorization: `Bearer ${token}` } },
      )
      if (!response.ok) return null
      const blob = await response.blob()
      if (!blob.type.startsWith('image/')) return null
      if (typeof URL.createObjectURL !== 'function') return null
      const url = URL.createObjectURL(blob)
      avatarUrlCache.set(key, url)
      notify()
      return url
    } catch {
      return null
    } finally {
      pendingLoads.delete(key)
    }
  })()
  pendingLoads.set(key, request)
  return request
}
