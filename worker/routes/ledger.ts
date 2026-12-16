import type { Context } from 'hono'
import { createTransactionSchema } from '../../shared/schemas'
import type { OkResponse, TransactionResponse } from '../../shared/types'
import type { AppEnv } from '../context'
import { ApiError } from '../errors'
import { parseJson } from '../http'
import {
  fetchTransactionRowById,
  getHistory,
  getHome,
  getPeople,
  getProfileDetail,
  toTransactionDTO,
} from '../ledger'
import { findProfileById } from '../profiles'
import { createReversalTransaction } from '../reversals'

function activeProfile(c: Context<AppEnv>) {
  const profile = c.get('profile')
  if (!profile) throw new ApiError(401, 'UNAUTHORIZED', 'Profile unlock required')
  return profile
}

export async function handleHome(c: Context<AppEnv>): Promise<Response> {
  return c.json(await getHome(c.env.DB, activeProfile(c)))
}

export async function handlePeople(c: Context<AppEnv>): Promise<Response> {
  return c.json(await getPeople(c.env.DB, activeProfile(c).id))
}

export async function handleProfileDetail(c: Context<AppEnv>): Promise<Response> {
  const id = c.req.param('id') ?? ''
  return c.json(await getProfileDetail(c.env.DB, id))
}

export async function handleHistory(c: Context<AppEnv>): Promise<Response> {
  return c.json(await getHistory(c.env.DB))
}

export async function handleCreateTransaction(c: Context<AppEnv>): Promise<Response> {
  const actor = activeProfile(c)
  const data = await parseJson(c, createTransactionSchema)
  const db = c.env.DB
  if (data.reversesTransactionId) {
    const transaction = await createReversalTransaction(db, actor, data)
    const body: TransactionResponse = { transaction }
    return c.json(body, 201)
  }
  const from = await findProfileById(db, data.fromProfileId)
  const to = await findProfileById(db, data.toProfileId)
  if (!from || from.removed_at !== null || !to || to.removed_at !== null) {
    throw new ApiError(400, 'INVALID_PROFILE', 'Profile not found or removed')
  }

  const id = crypto.randomUUID()
  const now = new Date().toISOString()
  const immediate = actor.id === from.id
  const status = immediate ? 'confirmed' : 'pending'
  await db
    .prepare(
      `INSERT INTO transactions (
        id, from_profile_id, to_profile_id, amount, note, status,
        created_by_profile_id, confirmed_by_profile_id, reverses_transaction_id,
        request_id, created_at, resolved_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?)`,
    )
    .bind(
      id,
      from.id,
      to.id,
      data.amount,
      data.note,
      status,
      actor.id,
      immediate ? actor.id : null,
      now,
      immediate ? now : null,
    )
    .run()

  const row = await fetchTransactionRowById(db, id)
  if (!row) throw new ApiError(500, 'INTERNAL_ERROR', 'Transaction could not be created')
  const body: TransactionResponse = { transaction: toTransactionDTO(row) }
  return c.json(body, 201)
}

interface PendingContext {
  fromId: string
  createdById: string
}

async function loadPendingForActor(
  c: Context<AppEnv>,
  id: string,
): Promise<{ actorId: string; pending: PendingContext }> {
  const actor = activeProfile(c)
  const row = await fetchTransactionRowById(c.env.DB, id)
  if (!row) throw new ApiError(404, 'NOT_FOUND', 'Transaction not found')
  const involved =
    actor.id === row.from_profile_id ||
    actor.id === row.to_profile_id ||
    actor.id === row.created_by_profile_id
  if (!involved) throw new ApiError(404, 'NOT_FOUND', 'Transaction not found')
  if (row.status !== 'pending') {
    throw new ApiError(409, 'ALREADY_RESOLVED', 'Transaction already resolved')
  }
  if (
    row.from_removed_at !== null ||
    row.to_removed_at !== null ||
    row.created_by_removed_at !== null
  ) {
    throw new ApiError(409, 'CONFLICT', 'A profile involved is no longer active')
  }
  return {
    actorId: actor.id,
    pending: { fromId: row.from_profile_id, createdById: row.created_by_profile_id },
  }
}

export async function handleConfirmTransaction(c: Context<AppEnv>): Promise<Response> {
  const id = c.req.param('id') ?? ''
  const { actorId, pending } = await loadPendingForActor(c, id)
  if (actorId !== pending.fromId) {
    throw new ApiError(403, 'FORBIDDEN', 'Only the sending profile can confirm')
  }
  const db = c.env.DB
  const now = new Date().toISOString()
  const result = await db
    .prepare(
      "UPDATE transactions SET status = 'confirmed', confirmed_by_profile_id = ?, resolved_at = ? WHERE id = ? AND status = 'pending'",
    )
    .bind(actorId, now, id)
    .run()
  if (!result.meta.changes) {
    throw new ApiError(409, 'ALREADY_RESOLVED', 'Transaction already resolved')
  }
  const row = await fetchTransactionRowById(db, id)
  if (!row) throw new ApiError(404, 'NOT_FOUND', 'Transaction not found')
  const body: TransactionResponse = { transaction: toTransactionDTO(row) }
  return c.json(body)
}

async function resolveWithoutConfirm(
  c: Context<AppEnv>,
  id: string,
  status: 'declined' | 'cancelled',
  requiredActor: 'from' | 'creator',
): Promise<Response> {
  const { actorId, pending } = await loadPendingForActor(c, id)
  const permitted = requiredActor === 'from' ? pending.fromId : pending.createdById
  if (actorId !== permitted) {
    throw new ApiError(
      403,
      'FORBIDDEN',
      requiredActor === 'from'
        ? 'Only the sending profile can decline'
        : 'Only the creator can cancel',
    )
  }
  const now = new Date().toISOString()
  const result = await c.env.DB.prepare(
    'UPDATE transactions SET status = ?, resolved_at = ? WHERE id = ? AND status = ?',
  )
    .bind(status, now, id, 'pending')
    .run()
  if (!result.meta.changes) {
    throw new ApiError(409, 'ALREADY_RESOLVED', 'Transaction already resolved')
  }
  const body: OkResponse = { ok: true }
  return c.json(body)
}

export function handleDeclineTransaction(c: Context<AppEnv>): Promise<Response> {
  return resolveWithoutConfirm(c, c.req.param('id') ?? '', 'declined', 'from')
}

export function handleCancelTransaction(c: Context<AppEnv>): Promise<Response> {
  return resolveWithoutConfirm(c, c.req.param('id') ?? '', 'cancelled', 'creator')
}
