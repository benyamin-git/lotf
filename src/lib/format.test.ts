import { describe, expect, it } from 'vitest'
import { formatDateTime, formatFeedTime, formatT, toLatinDigits } from './format'

describe('formatT', () => {
  it('formats Latin digits with the T symbol', () => {
    expect(formatT(50, 'en')).toBe('50 T')
    expect(formatT(0, 'en')).toBe('0 T')
    expect(formatT(200, 'en', { withSymbol: false })).toBe('200')
    expect(formatT(200, 'en', { sign: true })).toBe('+200 T')
    expect(formatT(-200, 'en', { sign: true })).toBe('−200 T')
    expect(formatT(0, 'en', { sign: true })).toBe('0 T')
    expect(formatT(-50, 'en')).toBe('−50 T')
  })

  it('formats Persian digits and the bidi-safe minus sign', () => {
    expect(formatT(50, 'fa')).toBe('۵۰ T')
    expect(formatT(-200, 'fa', { sign: true })).toBe('−۲۰۰ T')
    expect(formatT(200, 'fa', { sign: true })).toBe('+۲۰۰ T')
    expect(formatT(0, 'fa', { sign: true })).toBe('۰ T')
    expect(formatT(9007199254740991, 'fa')).toBe('۹۰۰۷۱۹۹۲۵۴۷۴۰۹۹۱ T')
  })
})

describe('formatDateTime', () => {
  it('formats Gregorian English dates and 24-hour times', () => {
    expect(formatDateTime('2026-12-16T10:20:00Z', 'en', 'UTC')).toBe('Dec 16, 2026 · 10:20')
  })

  it('formats Jalali dates with Persian digits', () => {
    expect(formatDateTime('2026-12-16T10:20:00Z', 'fa', 'UTC')).toBe('۲۵ آذر ۱۴۰۵ · ۱۰:۲۰')
  })

  it('respects the timezone parameter across a day boundary', () => {
    expect(formatDateTime('2026-12-16T10:20:00Z', 'en', 'Asia/Tehran')).toBe('Dec 16, 2026 · 13:50')
    expect(formatDateTime('2026-12-16T21:00:00Z', 'fa', 'Asia/Tehran')).toBe('۲۶ آذر ۱۴۰۵ · ۰۰:۳۰')
  })
})

describe('formatFeedTime', () => {
  const now = new Date('2026-12-16T12:00:00Z')

  it('shows Today and Yesterday for English', () => {
    expect(formatFeedTime('2026-12-16T10:20:00Z', 'en', now, 'UTC')).toBe('Today · 10:20')
    expect(formatFeedTime('2026-12-15T18:20:00Z', 'en', now, 'UTC')).toBe('Yesterday · 18:20')
    expect(formatFeedTime('2026-12-14T13:10:00Z', 'en', now, 'UTC')).toBe('Dec 14, 2026 · 13:10')
  })

  it('uses Jalali dates with time for Persian', () => {
    expect(formatFeedTime('2026-12-16T10:20:00Z', 'fa', now, 'UTC')).toBe('۲۵ آذر ۱۴۰۵ · ۱۰:۲۰')
    expect(formatFeedTime('2026-12-15T18:20:00Z', 'fa', now, 'UTC')).toBe('۲۴ آذر ۱۴۰۵ · ۱۸:۲۰')
  })

  it('uses the timezone when deciding Today/Yesterday', () => {
    // now is 2026-12-16T12:00Z = 15:30 in Tehran.
    expect(formatFeedTime('2026-12-15T21:00:00Z', 'en', now, 'Asia/Tehran')).toBe('Today · 00:30')
    expect(formatFeedTime('2026-12-15T20:00:00Z', 'en', now, 'Asia/Tehran')).toBe(
      'Yesterday · 23:30',
    )
    expect(formatFeedTime('2026-12-16T22:00:00Z', 'en', now, 'UTC')).toBe('Today · 22:00')
  })
})

describe('toLatinDigits', () => {
  it('normalizes Persian and Arabic digits', () => {
    expect(toLatinDigits('۱۲۳۴')).toBe('1234')
    expect(toLatinDigits('٤٥٦')).toBe('456')
  })
})
