import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import { usePolling } from './usePolling'

async function flush(ms = 0) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
    await Promise.resolve()
  })
}

let visibility: DocumentVisibilityState = 'visible'

beforeEach(() => {
  vi.useFakeTimers()
  visibility = 'visible'
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility)
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('usePolling', () => {
  it('loads immediately and polls every 10s while visible', async () => {
    const load = vi.fn().mockResolvedValueOnce('first').mockResolvedValueOnce('second')
    const { result } = renderHook(() => usePolling(load))
    expect(result.current.loading).toBe(true)
    await flush()
    expect(result.current.data).toBe('first')
    expect(result.current.loading).toBe(false)
    expect(load).toHaveBeenCalledTimes(1)

    await flush(9_999)
    expect(load).toHaveBeenCalledTimes(1)
    await flush(1)
    expect(load).toHaveBeenCalledTimes(2)
    expect(result.current.data).toBe('second')
  })

  it('pauses while hidden and refetches when visible again', async () => {
    const load = vi.fn().mockResolvedValue('value')
    renderHook(() => usePolling(load))
    await flush()
    expect(load).toHaveBeenCalledTimes(1)

    visibility = 'hidden'
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await flush(30_000)
    expect(load).toHaveBeenCalledTimes(1)

    visibility = 'visible'
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await flush()
    expect(load).toHaveBeenCalledTimes(2)
    await flush(10_000)
    expect(load).toHaveBeenCalledTimes(3)
  })

  it('refetches on window focus and on manual refetch', async () => {
    const load = vi.fn().mockResolvedValue('value')
    const { result } = renderHook(() => usePolling(load))
    await flush()
    expect(load).toHaveBeenCalledTimes(1)

    await act(async () => {
      window.dispatchEvent(new Event('focus'))
    })
    await flush()
    expect(load).toHaveBeenCalledTimes(2)

    await act(async () => {
      await result.current.refetch()
    })
    expect(load).toHaveBeenCalledTimes(3)
  })

  it('keeps the last data when a poll fails', async () => {
    const load = vi
      .fn()
      .mockResolvedValueOnce('first')
      .mockRejectedValueOnce(new ApiError(0, 'NETWORK_ERROR', 'offline'))
    const { result } = renderHook(() => usePolling(load))
    await flush()
    expect(result.current.data).toBe('first')
    expect(result.current.error).toBeNull()

    await flush(10_000)
    expect(result.current.data).toBe('first')
    expect(result.current.error).toBeInstanceOf(ApiError)
    expect(result.current.error?.code).toBe('NETWORK_ERROR')
  })

  it('clears the timer on unmount and supports disabling', async () => {
    const load = vi.fn().mockResolvedValue('value')
    const { unmount } = renderHook(() => usePolling(load))
    await flush()
    expect(load).toHaveBeenCalledTimes(1)
    unmount()
    await flush(30_000)
    expect(load).toHaveBeenCalledTimes(1)

    const disabledLoad = vi.fn().mockResolvedValue('value')
    renderHook(() => usePolling(disabledLoad, { enabled: false }))
    await flush(30_000)
    expect(disabledLoad).not.toHaveBeenCalled()
  })

  it('uses a custom interval', async () => {
    const load = vi.fn().mockResolvedValue('value')
    renderHook(() => usePolling(load, { intervalMs: 2_000 }))
    await flush()
    expect(load).toHaveBeenCalledTimes(1)
    await flush(2_000)
    expect(load).toHaveBeenCalledTimes(2)
  })
})
