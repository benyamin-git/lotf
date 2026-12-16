import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import { readCache, writeCache } from './cache'
import { useCachedResource } from './useCachedResource'

async function flush(ms = 0) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
    await Promise.resolve()
  })
}

function setOnline(value: boolean) {
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => value })
}

beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
  setOnline(true)
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  localStorage.clear()
})

describe('useCachedResource', () => {
  it('writes successful responses to the profile cache', async () => {
    const load = vi.fn().mockResolvedValue({ balance: 50 })
    const { result } = renderHook(() => useCachedResource('p1', 'home', load))
    await flush()
    expect(result.current.data).toEqual({ balance: 50 })
    expect(result.current.fromCache).toBe(false)
    expect(result.current.offline).toBe(false)
    expect(result.current.error).toBeNull()
    expect(readCache('p1', 'home')).toEqual({ balance: 50 })
  })

  it('falls back to cached data with offline flag on a network error', async () => {
    writeCache('p1', 'home', { balance: 25 })
    const load = vi.fn().mockRejectedValue(new ApiError(0, 'NETWORK_ERROR', 'offline'))
    const { result } = renderHook(() => useCachedResource('p1', 'home', load))
    await flush()
    expect(result.current.data).toEqual({ balance: 25 })
    expect(result.current.fromCache).toBe(true)
    expect(result.current.offline).toBe(true)
    expect(result.current.loading).toBe(false)
    expect(result.current.error?.code).toBe('NETWORK_ERROR')
  })

  it('reports offline immediately when navigator is offline and updates on online/offline events', async () => {
    setOnline(false)
    writeCache('p1', 'home', { balance: 10 })
    const load = vi.fn().mockResolvedValue({ balance: 10 })
    const { result } = renderHook(() => useCachedResource('p1', 'home', load))
    expect(result.current.data).toEqual({ balance: 10 })
    expect(result.current.offline).toBe(true)
    expect(result.current.fromCache).toBe(true)
    await flush()
    expect(result.current.offline).toBe(true)
    expect(result.current.fromCache).toBe(true)

    setOnline(true)
    await act(async () => {
      window.dispatchEvent(new Event('online'))
      vi.advanceTimersByTime(0)
    })
    await flush()
    expect(result.current.offline).toBe(false)
    expect(result.current.error).toBeNull()
  })

  it('refetches and refreshes the cache', async () => {
    const load = vi.fn().mockResolvedValueOnce({ balance: 1 }).mockResolvedValueOnce({ balance: 2 })
    const { result } = renderHook(() => useCachedResource('p1', 'home', load))
    await flush()
    expect(result.current.data).toEqual({ balance: 1 })
    await act(async () => {
      await result.current.refetch()
    })
    expect(result.current.data).toEqual({ balance: 2 })
    expect(readCache('p1', 'home')).toEqual({ balance: 2 })
  })

  it('drops cached data for authoritative 4xx errors such as 404', async () => {
    writeCache('p1', 'profile:p2', { profile: { id: 'p2', displayName: 'Gone' } })
    const load = vi.fn().mockRejectedValue(new ApiError(404, 'NOT_FOUND', 'Profile not found'))
    const { result } = renderHook(() => useCachedResource('p1', 'profile:p2', load))
    await flush()
    expect(result.current.data).toBeNull()
    expect(result.current.error?.code).toBe('NOT_FOUND')
    expect(result.current.fromCache).toBe(false)
    expect(result.current.offline).toBe(false)
  })

  it('treats a 5xx with cached data as read-only offline fallback', async () => {
    writeCache('p1', 'home', { balance: 25 })
    const load = vi.fn().mockRejectedValue(new ApiError(500, 'INTERNAL_ERROR', 'boom'))
    const { result } = renderHook(() => useCachedResource('p1', 'home', load))
    await flush()
    expect(result.current.data).toEqual({ balance: 25 })
    expect(result.current.error?.code).toBe('INTERNAL_ERROR')
    expect(result.current.offline).toBe(true)
    expect(result.current.fromCache).toBe(true)
  })
})
