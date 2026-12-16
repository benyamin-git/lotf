import { describe, expect, it } from 'vitest'
import { api, jsonBody } from './helpers'

describe('health', () => {
  it('responds to GET', async () => {
    const response = await api('/api/health')
    expect(response.status).toBe(200)
    expect(await jsonBody<{ ok: boolean }>(response)).toEqual({ ok: true })
  })

  it('echoes POST body size and rejects oversized bodies', async () => {
    const ok = await api('/api/health', {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: 'hello',
    })
    expect(ok.status).toBe(200)
    expect(await jsonBody<{ ok: boolean; bytes: number }>(ok)).toEqual({ ok: true, bytes: 5 })

    const big = await api('/api/health', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: 'x'.repeat(2_000_001),
    })
    expect(big.status).toBe(413)
  })
})
