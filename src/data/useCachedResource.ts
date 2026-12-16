import { useCallback, useEffect, useState } from 'react'
import type { ApiError } from '../api/client'
import { readCache, writeCache } from './cache'
import { usePolling } from './usePolling'

export interface CachedResourceResult<T> {
  data: T | null
  loading: boolean
  error: ApiError | null
  fromCache: boolean
  offline: boolean
  refetch: () => Promise<void>
}

export function useCachedResource<T>(
  profileId: string,
  key: string,
  load: () => Promise<T>,
): CachedResourceResult<T> {
  const [online, setOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine,
  )

  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])

  const wrappedLoad = useCallback(async () => {
    const result = await load()
    if (profileId) writeCache(profileId, key, result)
    return result
  }, [key, load, profileId])

  const {
    data: liveData,
    error,
    loading: liveLoading,
    refetch,
  } = usePolling(wrappedLoad, {
    enabled: Boolean(profileId),
  })

  const cached = profileId ? readCache<T>(profileId, key) : null
  const data = liveData ?? cached
  const networkFailed = error !== null && (error.status === 0 || error.code === 'NETWORK_ERROR')
  const offline = !online || (networkFailed && data !== null)
  const fromCache = data !== null && (liveData === null || !online || networkFailed)
  const loading = liveLoading && data === null

  return { data, loading, error, fromCache, offline, refetch }
}
