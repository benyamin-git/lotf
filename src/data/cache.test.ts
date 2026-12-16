import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearCache, readCache, writeCache } from './cache'

beforeEach(() => {
  localStorage.clear()
})

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

describe('cache', () => {
  it('round-trips JSON values under the versioned profile namespace', () => {
    expect(readCache('p1', 'home')).toBeNull()
    writeCache('p1', 'home', { balance: 50, pending: [] })
    expect(localStorage.getItem('lotf.cache.v1.p1.home')).toBe(
      JSON.stringify({ balance: 50, pending: [] }),
    )
    expect(readCache<{ balance: number; pending: unknown[] }>('p1', 'home')).toEqual({
      balance: 50,
      pending: [],
    })
    expect(readCache('p2', 'home')).toBeNull()
    expect(readCache('p1', 'people')).toBeNull()
  })

  it('clears one profile or all cached profiles without touching preferences', () => {
    localStorage.setItem('lotf.language', 'fa')
    writeCache('p1', 'home', { a: 1 })
    writeCache('p1', 'people', { b: 2 })
    writeCache('p2', 'home', { c: 3 })
    clearCache('p1')
    expect(readCache('p1', 'home')).toBeNull()
    expect(readCache('p1', 'people')).toBeNull()
    expect(readCache('p2', 'home')).toEqual({ c: 3 })
    expect(localStorage.getItem('lotf.language')).toBe('fa')
    clearCache()
    expect(readCache('p2', 'home')).toBeNull()
    expect(localStorage.getItem('lotf.language')).toBe('fa')
  })

  it('returns null for invalid JSON and is safe when storage throws', () => {
    localStorage.setItem('lotf.cache.v1.p1.home', '{bad')
    expect(readCache('p1', 'home')).toBeNull()
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota')
    })
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('denied')
    })
    expect(readCache('p1', 'home')).toBeNull()
    expect(() => writeCache('p1', 'home', { a: 1 })).not.toThrow()
    expect(() => clearCache()).not.toThrow()
  })
})
