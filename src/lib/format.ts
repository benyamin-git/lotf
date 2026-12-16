import { normalizeDigits } from '../../shared/validation'
import type { Language } from '../../shared/types'

export const toLatinDigits = normalizeDigits

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹'

export function toLocaleDigits(value: string | number, lang: Language): string {
  const latin = normalizeDigits(String(value))
  if (lang !== 'fa') return latin
  return latin.replace(/[0-9]/g, (digit) => PERSIAN_DIGITS[Number(digit)] ?? digit)
}

export interface FormatTOptions {
  sign?: boolean
  withSymbol?: boolean
}

export function formatT(amount: number, lang: Language, opts: FormatTOptions = {}): string {
  const { sign = false, withSymbol = true } = opts
  let prefix = ''
  if (amount < 0) prefix = '−'
  else if (sign && amount > 0) prefix = '+'
  const digits = toLocaleDigits(Math.abs(amount), lang)
  return `${prefix}${digits}${withSymbol ? ' T' : ''}`
}

function timeZoneOption(timeZone?: string): { timeZone?: string } {
  return timeZone ? { timeZone } : {}
}

export function formatDateTime(iso: string, lang: Language, timeZone?: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  const tz = timeZoneOption(timeZone)
  if (lang === 'fa') {
    const datePart = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      ...tz,
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(date)
    const timePart = new Intl.DateTimeFormat('fa-IR', {
      ...tz,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(date)
    return `${datePart} · ${timePart}`
  }
  const datePart = new Intl.DateTimeFormat('en-US', {
    ...tz,
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date)
  const timePart = new Intl.DateTimeFormat('en-GB', {
    ...tz,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
  return `${datePart} · ${timePart}`
}

function dayKey(date: Date, timeZone?: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    ...timeZoneOption(timeZone),
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

export function formatFeedTime(
  iso: string,
  lang: Language,
  now: Date = new Date(),
  timeZone?: string,
): string {
  if (lang === 'fa') return formatDateTime(iso, 'fa', timeZone)
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  const timePart = new Intl.DateTimeFormat('en-GB', {
    ...timeZoneOption(timeZone),
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
  const key = dayKey(date, timeZone)
  if (key === dayKey(now, timeZone)) return `Today · ${timePart}`
  if (key === dayKey(new Date(now.getTime() - 86_400_000), timeZone)) {
    return `Yesterday · ${timePart}`
  }
  return formatDateTime(iso, 'en', timeZone)
}
