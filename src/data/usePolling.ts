import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../api/client'

export interface PollingOptions {
  intervalMs?: number
  enabled?: boolean
}

export interface PollingResult<T> {
  data: T | null
  error: ApiError | null
  loading: boolean
  refetch: () => Promise<void>
}

function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error
  return new ApiError(0, 'NETWORK_ERROR', error instanceof Error ? error.message : 'Network error')
}

export function usePolling<T>(load: () => Promise<T>, opts: PollingOptions = {}): PollingResult<T> {
  const { intervalMs = 10_000, enabled = true } = opts
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [loading, setLoading] = useState(true)
  const requestIdRef = useRef(0)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const refetch = useCallback(async () => {
    if (!enabled) return
    const requestId = (requestIdRef.current += 1)
    try {
      const result = await load()
      if (!mountedRef.current || requestId !== requestIdRef.current) return
      setData(result)
      setError(null)
    } catch (caught) {
      if (!mountedRef.current || requestId !== requestIdRef.current) return
      setError(toApiError(caught))
    } finally {
      if (mountedRef.current && requestId === requestIdRef.current) setLoading(false)
    }
  }, [enabled, load])

  useEffect(() => {
    if (!enabled) return
    void (async () => {
      await refetch()
    })()
  }, [enabled, refetch])

  useEffect(() => {
    if (!enabled) return
    let timer: number | null = null
    const clear = () => {
      if (timer !== null) {
        window.clearInterval(timer)
        timer = null
      }
    }
    const start = () => {
      clear()
      timer = window.setInterval(() => {
        if (document.visibilityState === 'visible') void refetch()
      }, intervalMs)
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refetch()
        start()
      } else {
        clear()
      }
    }
    const onFocus = () => {
      void refetch()
    }
    if (document.visibilityState === 'visible') start()
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('focus', onFocus)
    return () => {
      clear()
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('focus', onFocus)
    }
  }, [enabled, intervalMs, refetch])

  return { data, error, loading, refetch }
}
