import { z } from 'zod'
import { NOTE_MAX, normalizeCardNumber, normalizeDisplayName, sanitizeNote } from './validation'

const pinSchema = z.string().regex(/^\d{4,6}$/, 'PIN must be 4–6 digits')
const idSchema = z.string().min(1)

function transformOrIssue<T>(
  ctx: { addIssue: (issue: { code: 'custom'; message: string }) => void },
  fn: () => T,
  fallback: typeof z.NEVER,
) {
  try {
    return fn()
  } catch (error) {
    ctx.addIssue({
      code: 'custom',
      message: error instanceof Error ? error.message : 'Invalid value',
    })
    return fallback
  }
}

const displayNameSchema = z
  .string()
  .transform((raw, ctx) => transformOrIssue(ctx, () => normalizeDisplayName(raw), z.NEVER))

const cardNumberSchema = z
  .string()
  .nullable()
  .transform((raw, ctx) => {
    if (raw === null || raw.trim() === '') return null
    const normalized = normalizeCardNumber(raw)
    if (!normalized) {
      ctx.addIssue({ code: 'custom', message: 'Card number must be exactly 16 digits' })
      return z.NEVER
    }
    return normalized
  })

const noteSchema = z
  .string()
  .optional()
  .transform((raw, ctx) => {
    if (raw === undefined) return ''
    return transformOrIssue(ctx, () => sanitizeNote(raw), z.NEVER)
  })

const amountSchema = z
  .number()
  .int('Amount must be an integer')
  .min(1, 'Amount must be at least 1 T')
  .max(Number.MAX_SAFE_INTEGER, 'Amount is too large')

export const unlockSchema = z.object({
  code: z.string().trim().min(1).max(512),
})

export const createProfileSchema = z.object({
  displayName: displayNameSchema,
  pin: pinSchema,
  cardNumber: cardNumberSchema.optional().transform((value) => value ?? null),
})

export const unlockProfileSchema = z.object({
  pin: pinSchema,
})

export const patchMeSchema = z
  .object({
    displayName: displayNameSchema.optional(),
    cardNumber: cardNumberSchema.optional(),
  })
  .refine(
    (value) => value.displayName !== undefined || value.cardNumber !== undefined,
    'No changes provided',
  )

export const changePinSchema = z.object({
  currentPin: pinSchema,
  newPin: pinSchema,
})

export const createTransactionSchema = z
  .object({
    fromProfileId: idSchema,
    toProfileId: idSchema,
    amount: amountSchema,
    note: noteSchema,
    reversesTransactionId: z.string().min(1).nullable().optional(),
  })
  .refine((value) => value.fromProfileId !== value.toProfileId, {
    message: 'Cannot transfer to the same profile',
    path: ['toProfileId'],
  })

export const createRequestSchema = z.object({
  fromProfileId: idSchema,
  amount: amountSchema,
  note: noteSchema,
})

export type UnlockInput = z.infer<typeof unlockSchema>
export type CreateProfileInput = z.infer<typeof createProfileSchema>
export type UnlockProfileInput = z.infer<typeof unlockProfileSchema>
export type PatchMeInput = z.infer<typeof patchMeSchema>
export type ChangePinInput = z.infer<typeof changePinSchema>
export type CreateTransactionInput = z.infer<typeof createTransactionSchema>
export type CreateRequestInput = z.infer<typeof createRequestSchema>

export { NOTE_MAX }
