export const NOTE_MAX = 140
export const PIN_MIN = 4
export const PIN_MAX = 6
export const CARD_DIGITS = 16
export const NAME_MAX = 32

export function normalizeDigits(input: string): string {
  let output = ''
  for (const char of input) {
    const code = char.charCodeAt(0)
    if (code >= 0x06f0 && code <= 0x06f9) {
      output += String.fromCharCode(code - 0x06f0 + 48)
    } else if (code >= 0x0660 && code <= 0x0669) {
      output += String.fromCharCode(code - 0x0660 + 48)
    } else {
      output += char
    }
  }
  return output
}

export function parseAmount(raw: string): number | null {
  const cleaned = normalizeDigits(raw).trim()
  if (!/^\d+$/.test(cleaned)) return null
  const value = Number(cleaned)
  if (!Number.isSafeInteger(value) || value < 1) return null
  return value
}

export function parsePin(raw: string): string | null {
  const cleaned = normalizeDigits(raw).trim()
  const pattern = new RegExp(`^\\d{${PIN_MIN},${PIN_MAX}}$`)
  return pattern.test(cleaned) ? cleaned : null
}

export function normalizeCardNumber(raw: string): string | null {
  const cleaned = normalizeDigits(raw).replace(/[\s-]/g, '')
  return /^\d{16}$/.test(cleaned) ? cleaned : null
}

export function formatCardNumber(digits: string): string {
  return normalizeDigits(digits)
    .replace(/\D/g, '')
    .replace(/(.{4})/g, '$1 ')
    .trim()
}

export function normalizeDisplayName(raw: string): string {
  const name = raw.trim().replace(/\s+/g, ' ')
  const length = Array.from(name).length
  if (length < 1 || length > NAME_MAX) {
    throw new Error(`Display name must be 1–${NAME_MAX} characters`)
  }
  return name
}

export function displayNameKey(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').toLowerCase()
}

export function sanitizeNote(raw: string | undefined): string {
  const note = (raw ?? '').trim()
  if (Array.from(note).length > NOTE_MAX) {
    throw new Error(`Note must be at most ${NOTE_MAX} characters`)
  }
  return note
}
