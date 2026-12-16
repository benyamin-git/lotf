const CACHE_PREFIX = 'lotf.cache.v1'

function storageKey(profileId: string, key: string): string {
  return `${CACHE_PREFIX}.${profileId}.${key}`
}

export function readCache<T>(profileId: string, key: string): T | null {
  try {
    const raw = globalThis.localStorage.getItem(storageKey(profileId, key))
    if (!raw) return null
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

export function writeCache<T>(profileId: string, key: string, data: T): void {
  try {
    globalThis.localStorage.setItem(storageKey(profileId, key), JSON.stringify(data))
  } catch {
    // Storage can be full or blocked; live state still works.
  }
}

export function clearCache(profileId?: string): void {
  try {
    const prefix = profileId ? `${CACHE_PREFIX}.${profileId}.` : `${CACHE_PREFIX}.`
    const keys: string[] = []
    for (let index = 0; index < globalThis.localStorage.length; index += 1) {
      const key = globalThis.localStorage.key(index)
      if (key && key.startsWith(prefix)) keys.push(key)
    }
    for (const key of keys) globalThis.localStorage.removeItem(key)
  } catch {
    // Ignore storage errors.
  }
}
