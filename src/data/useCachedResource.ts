import { useCallback } from 'react'
import type { ApiError } from '../api/client'
import { readCache, writeCache } from './cache'
import { useOnline } from './useOnline'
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
  const online = useOnline()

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
  const isClientError = error !== null && error.status >= 400 && error.status < 500
  const data = isClientError ? null : (liveData ?? cached)
  const failedWithData = error !== null && data !== null
  const offline =
    !online ||
    (failedWithData &&
      (error.status === 0 || error.code === 'NETWORK_ERROR' || error.status >= 500))
  const fromCache = data !== null && (liveData === null || !online || error !== null)
  const loading = liveLoading && data === null

  return { data, loading, error, fromCache, offline, refetch }
}
