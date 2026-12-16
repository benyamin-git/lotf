import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import {
  createProfileSchema,
  createRequestSchema,
  createTransactionSchema,
  patchMeSchema,
  changePinSchema,
  unlockProfileSchema,
  unlockSchema,
} from './schemas'
import {
  CARD_DIGITS,
  NOTE_MAX,
  PIN_MAX,
  PIN_MIN,
  displayNameKey,
  formatCardNumber,
  normalizeCardNumber,
  normalizeDigits,
  normalizeDisplayName,
  parseAmount,
  parsePin,
  sanitizeNote,
} from './validation'

describe('normalizeDigits', () => {
  it('converts Persian and Arabic-Indic digits to ASCII', () => {
    expect(normalizeDigits('۰۱۲۳۴۵۶۷۸۹')).toBe('0123456789')
    expect(normalizeDigits('٠١٢٣٤٥٦٧٨٩')).toBe('0123456789')
    expect(normalizeDigits('۵۰ T')).toBe('50 T')
    expect(normalizeDigits('abc 123')).toBe('abc 123')
  })
})

describe('parseAmount', () => {
  it('parses positive integer T values', () => {
    expect(parseAmount('1')).toBe(1)
    expect(parseAmount('50')).toBe(50)
    expect(parseAmount(' 100 ')).toBe(100)
    expect(parseAmount('۰۱۰۰')).toBe(100)
    expect(parseAmount(String(Number.MAX_SAFE_INTEGER))).toBe(Number.MAX_SAFE_INTEGER)
  })

  it('rejects zero, negatives, fractions, garbage and oversized values', () => {
    expect(parseAmount('0')).toBeNull()
    expect(parseAmount('000')).toBeNull()
    expect(parseAmount('-5')).toBeNull()
    expect(parseAmount('+5')).toBeNull()
    expect(parseAmount('1.5')).toBeNull()
    expect(parseAmount('1,000')).toBeNull()
    expect(parseAmount('1e3')).toBeNull()
    expect(parseAmount('abc')).toBeNull()
    expect(parseAmount('')).toBeNull()
    expect(parseAmount('9007199254740992')).toBeNull()
  })
})

describe('parsePin', () => {
  it('accepts 4 to 6 digits including Persian digits', () => {
    expect(PIN_MIN).toBe(4)
    expect(PIN_MAX).toBe(6)
    expect(parsePin('1234')).toBe('1234')
    expect(parsePin('123456')).toBe('123456')
    expect(parsePin('۱۲۳۴')).toBe('1234')
    expect(parsePin(' 1234 ')).toBe('1234')
  })

  it('rejects wrong lengths and non-digits', () => {
    expect(parsePin('123')).toBeNull()
    expect(parsePin('1234567')).toBeNull()
    expect(parsePin('12a4')).toBeNull()
    expect(parsePin('')).toBeNull()
  })
})

describe('card helpers', () => {
  it('normalizes 16 digits with spaces, dashes or Persian digits', () => {
    expect(CARD_DIGITS).toBe(16)
    expect(normalizeCardNumber('6037 9912 3456 7890')).toBe('6037991234567890')
    expect(normalizeCardNumber('6037-9912-3456-7890')).toBe('6037991234567890')
    expect(normalizeCardNumber('۶۰۳۷۹۹۱۲۳۴۵۶۷۸۹۰')).toBe('6037991234567890')
    expect(normalizeCardNumber('6037 9912 3456 789')).toBeNull()
    expect(normalizeCardNumber('6037 9912 3456 78901')).toBeNull()
    expect(normalizeCardNumber('6037 9912 3456 78a0')).toBeNull()
  })

  it('formats digits in groups of four', () => {
    expect(formatCardNumber('6037991234567890')).toBe('6037 9912 3456 7890')
  })
})

describe('display name helpers', () => {
  it('trims, collapses whitespace and enforces 1–32 chars', () => {
    expect(normalizeDisplayName('  Sara  ')).toBe('Sara')
    expect(normalizeDisplayName('Sara\t  Joon')).toBe('Sara Joon')
    expect(normalizeDisplayName('a'.repeat(32))).toBe('a'.repeat(32))
    expect(() => normalizeDisplayName('')).toThrow()
    expect(() => normalizeDisplayName('   ')).toThrow()
    expect(() => normalizeDisplayName('a'.repeat(33))).toThrow()
  })

  it('builds case-insensitive keys', () => {
    expect(displayNameKey('  Sara   JOON ')).toBe('sara joon')
    expect(displayNameKey('نیما')).toBe('نیما')
  })
})

describe('sanitizeNote', () => {
  it('trims and allows empty notes up to 140 chars', () => {
    expect(NOTE_MAX).toBe(140)
    expect(sanitizeNote(undefined)).toBe('')
    expect(sanitizeNote('  Coffee  ')).toBe('Coffee')
    expect(sanitizeNote('')).toBe('')
    expect(sanitizeNote('a'.repeat(140))).toBe('a'.repeat(140))
  })

  it('rejects notes longer than 140 chars', () => {
    expect(() => sanitizeNote('a'.repeat(141))).toThrow()
    expect(() => sanitizeNote('ب'.repeat(141))).toThrow()
    expect(() => sanitizeNote('  ' + 'a'.repeat(141))).toThrow()
  })
})

describe('zod schemas', () => {
  it('unlockSchema requires a non-empty code', () => {
    expect(unlockSchema.safeParse({ code: 'secret-code' }).success).toBe(true)
    expect(unlockSchema.safeParse({ code: '' }).success).toBe(false)
    expect(unlockSchema.safeParse({}).success).toBe(false)
  })

  it('createProfileSchema normalizes name and card and validates pin', () => {
    const ok = createProfileSchema.safeParse({
      displayName: '  Sara ',
      pin: '1234',
      cardNumber: '6037 9912 3456 7890',
    })
    expect(ok.success).toBe(true)
    if (ok.success) {
      expect(ok.data).toEqual({
        displayName: 'Sara',
        pin: '1234',
        cardNumber: '6037991234567890',
      })
    }
    const minimal = createProfileSchema.safeParse({ displayName: 'Sara', pin: '123456' })
    expect(minimal.success).toBe(true)
    if (minimal.success) expect(minimal.data.cardNumber).toBeNull()
    const cleared = createProfileSchema.safeParse({
      displayName: 'Sara',
      pin: '1234',
      cardNumber: '',
    })
    expect(cleared.success).toBe(true)
    if (cleared.success) expect(cleared.data.cardNumber).toBeNull()

    expect(createProfileSchema.safeParse({ displayName: '', pin: '1234' }).success).toBe(false)
    expect(createProfileSchema.safeParse({ displayName: 'Sara', pin: '123' }).success).toBe(false)
    expect(
      createProfileSchema.safeParse({ displayName: 'Sara', pin: '1234', cardNumber: '1234' })
        .success,
    ).toBe(false)
  })

  it('unlockProfileSchema validates 4–6 digit PINs', () => {
    expect(unlockProfileSchema.safeParse({ pin: '1234' }).success).toBe(true)
    expect(unlockProfileSchema.safeParse({ pin: '123' }).success).toBe(false)
  })

  it('patchMeSchema accepts a name and/or card and can clear the card', () => {
    const cleared = patchMeSchema.safeParse({ cardNumber: null })
    expect(cleared.success).toBe(true)
    if (cleared.success) expect(cleared.data.cardNumber).toBeNull()
    const emptyCard = patchMeSchema.safeParse({ cardNumber: '' })
    expect(emptyCard.success).toBe(true)
    if (emptyCard.success) expect(emptyCard.data.cardNumber).toBeNull()
    expect(patchMeSchema.safeParse({}).success).toBe(false)
    expect(patchMeSchema.safeParse({ displayName: '   ' }).success).toBe(false)
    expect(patchMeSchema.safeParse({ cardNumber: '123' }).success).toBe(false)
  })

  it('changePinSchema only accepts two valid PINs', () => {
    expect(changePinSchema.safeParse({ currentPin: '1234', newPin: '123456' }).success).toBe(true)
    expect(changePinSchema.safeParse({ currentPin: '1234', newPin: '12' }).success).toBe(false)
  })

  it('createTransactionSchema validates amount, profiles, note and self-transfer', () => {
    const ok = createTransactionSchema.safeParse({
      fromProfileId: 'sara',
      toProfileId: 'nima',
      amount: 50,
      note: '  Lunch ',
    })
    expect(ok.success).toBe(true)
    if (ok.success)
      expect(ok.data).toEqual({
        fromProfileId: 'sara',
        toProfileId: 'nima',
        amount: 50,
        note: 'Lunch',
      })
    const max = createTransactionSchema.safeParse({
      fromProfileId: 'sara',
      toProfileId: 'nima',
      amount: Number.MAX_SAFE_INTEGER,
    })
    expect(max.success).toBe(true)
    if (max.success) expect(max.data.note).toBe('')

    const invalid = [
      { fromProfileId: 'sara', toProfileId: 'nima', amount: 0 },
      { fromProfileId: 'sara', toProfileId: 'nima', amount: -1 },
      { fromProfileId: 'sara', toProfileId: 'nima', amount: 1.5 },
      { fromProfileId: 'sara', toProfileId: 'nima', amount: Number.MAX_SAFE_INTEGER + 1 },
      { fromProfileId: 'sara', toProfileId: 'nima', amount: 10, note: 'x'.repeat(141) },
      { fromProfileId: 'sara', toProfileId: 'sara', amount: 10 },
      { fromProfileId: '', toProfileId: 'nima', amount: 10 },
      { fromProfileId: 'sara', toProfileId: 'nima', amount: '10' },
    ]
    for (const body of invalid) {
      expect(createTransactionSchema.safeParse(body).success, JSON.stringify(body)).toBe(false)
    }
  })

  it('createTransactionSchema accepts an optional reversal link', () => {
    const res = createTransactionSchema.safeParse({
      fromProfileId: 'sara',
      toProfileId: 'nima',
      amount: 50,
      reversesTransactionId: 'tx-1',
    })
    expect(res.success).toBe(true)
    if (res.success) expect(res.data.reversesTransactionId).toBe('tx-1')
  })

  it('createRequestSchema validates fromProfileId, amount and note', () => {
    const ok = createRequestSchema.safeParse({ fromProfileId: 'kian', amount: 100, note: ' Taxi ' })
    expect(ok.success).toBe(true)
    if (ok.success) expect(ok.data).toEqual({ fromProfileId: 'kian', amount: 100, note: 'Taxi' })
    expect(createRequestSchema.safeParse({ fromProfileId: 'kian', amount: 0 }).success).toBe(false)
    expect(createRequestSchema.safeParse({ fromProfileId: '', amount: 10 }).success).toBe(false)
    expect(
      createRequestSchema.safeParse({ fromProfileId: 'kian', amount: 10, note: 'x'.repeat(141) })
        .success,
    ).toBe(false)
  })
})

// Keep zod imported for consumers that type schemas with it.
export type Schema<T extends z.ZodType> = z.infer<T>
