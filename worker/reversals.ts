import type { CreateTransactionInput } from '../shared/schemas'
import type { TransactionDTO } from '../shared/types'
import { ApiError } from './errors'
import { fetchTransactionRowById, toTransactionDTO } from './ledger'
import { findProfileById, type ProfileRow } from './profiles'

function isUniqueReversalError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return message.includes('UNIQUE') && message.includes('reverses_transaction_id')
}

export async function createReversalTransaction(
  db: D1Database,
  actor: ProfileRow,
  data: CreateTransactionInput,
): Promise<TransactionDTO> {
  const reversesId = data.reversesTransactionId
  if (!reversesId) throw new ApiError(400, 'INVALID_REVERSAL', 'Invalid reversal')
  const original = await fetchTransactionRowById(db, reversesId)
  if (!original) throw new ApiError(404, 'NOT_FOUND', 'Transaction not found')
  if (
    data.fromProfileId !== original.to_profile_id ||
    data.toProfileId !== original.from_profile_id ||
    data.amount !== original.amount
  ) {
    throw new ApiError(
      400,
      'INVALID_REVERSAL',
      'Reversal must be the full opposite-direction amount',
    )
  }
  if (original.reverses_transaction_id !== null) {
    throw new ApiError(409, 'NOT_REVERSIBLE', 'A reversal cannot be reversed')
  }
  if (original.status !== 'confirmed') {
    throw new ApiError(409, 'NOT_REVERSIBLE', 'Only confirmed transactions can be reversed')
  }
  const activeReversal = await db
    .prepare(
      "SELECT id FROM transactions WHERE reverses_transaction_id = ? AND status IN ('pending', 'confirmed') LIMIT 1",
    )
    .bind(original.id)
    .first<{ id: string }>()
  if (activeReversal) {
    throw new ApiError(409, 'ALREADY_REVERSED', 'Transaction already has an active reversal')
  }
  const fromProfile = await findProfileById(db, original.to_profile_id)
  const toProfile = await findProfileById(db, original.from_profile_id)
  if (
    !fromProfile ||
    fromProfile.removed_at !== null ||
    !toProfile ||
    toProfile.removed_at !== null
  ) {
    throw new ApiError(400, 'INVALID_PROFILE', 'Profile not found or removed')
  }

  const id = crypto.randomUUID()
  const now = new Date().toISOString()
  const immediate = actor.id === fromProfile.id
  const status = immediate ? 'confirmed' : 'pending'
  try {
    await db
      .prepare(
        `INSERT INTO transactions (
          id, from_profile_id, to_profile_id, amount, note, status,
          created_by_profile_id, confirmed_by_profile_id, reverses_transaction_id,
          request_id, created_at, resolved_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)`,
      )
      .bind(
        id,
        fromProfile.id,
        toProfile.id,
        original.amount,
        data.note,
        status,
        actor.id,
        immediate ? actor.id : null,
        original.id,
        now,
        immediate ? now : null,
      )
      .run()
  } catch (error) {
    if (isUniqueReversalError(error)) {
      throw new ApiError(409, 'ALREADY_REVERSED', 'Transaction already has an active reversal')
    }
    throw error
  }
  const row = await fetchTransactionRowById(db, id)
  if (!row) throw new ApiError(500, 'INTERNAL_ERROR', 'Reversal could not be created')
  return toTransactionDTO(row)
}
