import type { Context } from 'hono'
import { createRequestSchema } from '../shared/schemas'
import type {
  AcceptRequestResponse,
  OkResponse,
  RequestDTO,
  RequestResponse,
  RequestStatus,
} from '../shared/types'
import type { AppEnv } from './context'
import { ApiError } from './errors'
import { parseJson } from './http'
import { fetchTransactionRowById, joinedProfileRef, toTransactionDTO } from './ledger'
import { findProfileById } from './profiles'

interface RequestJoinRow {
  id: string
  requester_profile_id: string
  from_profile_id: string
  amount: number
  note: string
  status: RequestStatus
  created_at: string
  resolved_at: string | null
  requester_display_name: string
  requester_removed_at: string | null
  requester_avatar_key: string | null
  from_display_name: string
  from_removed_at: string | null
  from_avatar_key: string | null
}

const REQUEST_JOIN_SELECT = `
  SELECT
    r.id, r.requester_profile_id, r.from_profile_id, r.amount, r.note, r.status,
    r.created_at, r.resolved_at,
    pr.display_name AS requester_display_name,
    pr.removed_at AS requester_removed_at,
    pr.avatar_key AS requester_avatar_key,
    pfr.display_name AS from_display_name,
    pfr.removed_at AS from_removed_at,
    pfr.avatar_key AS from_avatar_key
  FROM requests r
  JOIN profiles pr ON pr.id = r.requester_profile_id
  JOIN profiles pfr ON pfr.id = r.from_profile_id
`

function toRequestDTO(row: RequestJoinRow): RequestDTO {
  return {
    id: row.id,
    requester: joinedProfileRef(
      row.requester_profile_id,
      row.requester_display_name,
      row.requester_removed_at,
      row.requester_avatar_key,
    ),
    from: joinedProfileRef(
      row.from_profile_id,
      row.from_display_name,
      row.from_removed_at,
      row.from_avatar_key,
    ),
    amount: row.amount,
    note: row.note,
    status: row.status,
    createdAt: row.created_at,
    resolvedAt: row.resolved_at,
  }
}

function fetchRequestJoinedById(db: D1Database, id: string): Promise<RequestJoinRow | null> {
  return db.prepare(`${REQUEST_JOIN_SELECT} WHERE r.id = ?`).bind(id).first<RequestJoinRow>()
}

function activeProfile(c: Context<AppEnv>) {
  const profile = c.get('profile')
  if (!profile) throw new ApiError(401, 'UNAUTHORIZED', 'Profile unlock required')
  return profile
}

export async function handleCreateRequest(c: Context<AppEnv>): Promise<Response> {
  const actor = activeProfile(c)
  const data = await parseJson(c, createRequestSchema)
  if (data.fromProfileId === actor.id) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Cannot request from yourself')
  }
  const db = c.env.DB
  const target = await findProfileById(db, data.fromProfileId)
  if (!target || target.removed_at !== null) {
    throw new ApiError(400, 'INVALID_PROFILE', 'Profile not found or removed')
  }
  const id = crypto.randomUUID()
  const now = new Date().toISOString()
  await db
    .prepare(
      `INSERT INTO requests (
        id, requester_profile_id, from_profile_id, amount, note, status, created_at, resolved_at
      ) VALUES (?, ?, ?, ?, ?, 'pending', ?, NULL)`,
    )
    .bind(id, actor.id, target.id, data.amount, data.note, now)
    .run()
  const row = await fetchRequestJoinedById(db, id)
  if (!row) throw new ApiError(500, 'INTERNAL_ERROR', 'Request could not be created')
  const body: RequestResponse = { request: toRequestDTO(row) }
  return c.json(body, 201)
}

async function loadPendingRequest(
  c: Context<AppEnv>,
  id: string,
): Promise<{ actorId: string; row: RequestJoinRow }> {
  const actor = activeProfile(c)
  const row = await fetchRequestJoinedById(c.env.DB, id)
  if (!row) throw new ApiError(404, 'NOT_FOUND', 'Request not found')
  const involved = actor.id === row.requester_profile_id || actor.id === row.from_profile_id
  if (!involved) throw new ApiError(404, 'NOT_FOUND', 'Request not found')
  if (row.status !== 'pending') {
    throw new ApiError(409, 'ALREADY_RESOLVED', 'Request already resolved')
  }
  if (row.requester_removed_at !== null || row.from_removed_at !== null) {
    throw new ApiError(409, 'CONFLICT', 'A profile involved is no longer active')
  }
  return { actorId: actor.id, row }
}

export async function handleAcceptRequest(c: Context<AppEnv>): Promise<Response> {
  const id = c.req.param('id') ?? ''
  const { actorId, row } = await loadPendingRequest(c, id)
  if (actorId !== row.from_profile_id) {
    throw new ApiError(403, 'FORBIDDEN', 'Only the requested profile can accept')
  }
  const db = c.env.DB
  const now = new Date().toISOString()
  const transactionId = crypto.randomUUID()
  const results = await db.batch([
    db
      .prepare(
        "UPDATE requests SET status = 'accepted', resolved_at = ? WHERE id = ? AND status = 'pending'",
      )
      .bind(now, id),
    db
      .prepare(
        `INSERT INTO transactions (
          id, from_profile_id, to_profile_id, amount, note, status,
          created_by_profile_id, confirmed_by_profile_id, reverses_transaction_id,
          request_id, created_at, resolved_at
        )
        SELECT ?, ?, ?, ?, ?, 'confirmed', ?, ?, NULL, ?, ?, ?
        WHERE changes() = 1`,
      )
      .bind(
        transactionId,
        row.from_profile_id,
        row.requester_profile_id,
        row.amount,
        row.note,
        actorId,
        actorId,
        id,
        now,
        now,
      ),
  ])
  const updateResult = results[0]
  const insertResult = results[1]
  if (!updateResult?.meta.changes) {
    throw new ApiError(409, 'ALREADY_RESOLVED', 'Request already resolved')
  }
  if (!insertResult?.meta.changes) {
    throw new ApiError(500, 'INTERNAL_ERROR', 'Request transaction could not be created')
  }
  const transactionRow = await fetchTransactionRowById(db, transactionId)
  const updated = await fetchRequestJoinedById(db, id)
  if (!transactionRow || !updated) {
    throw new ApiError(500, 'INTERNAL_ERROR', 'Request could not be accepted')
  }
  const body: AcceptRequestResponse = {
    request: toRequestDTO(updated),
    transaction: toTransactionDTO(transactionRow),
  }
  return c.json(body)
}

async function resolveRequest(
  c: Context<AppEnv>,
  id: string,
  status: 'declined' | 'cancelled',
  requiredActor: 'from' | 'requester',
): Promise<Response> {
  const { actorId, row } = await loadPendingRequest(c, id)
  const permitted = requiredActor === 'from' ? row.from_profile_id : row.requester_profile_id
  if (actorId !== permitted) {
    throw new ApiError(
      403,
      'FORBIDDEN',
      requiredActor === 'from'
        ? 'Only the requested profile can decline'
        : 'Only the requester can cancel',
    )
  }
  const now = new Date().toISOString()
  const result = await c.env.DB.prepare(
    "UPDATE requests SET status = ?, resolved_at = ? WHERE id = ? AND status = 'pending'",
  )
    .bind(status, now, id)
    .run()
  if (!result.meta.changes) {
    throw new ApiError(409, 'ALREADY_RESOLVED', 'Request already resolved')
  }
  const body: OkResponse = { ok: true }
  return c.json(body)
}

export function handleDeclineRequest(c: Context<AppEnv>): Promise<Response> {
  return resolveRequest(c, c.req.param('id') ?? '', 'declined', 'from')
}

export function handleCancelRequest(c: Context<AppEnv>): Promise<Response> {
  return resolveRequest(c, c.req.param('id') ?? '', 'cancelled', 'requester')
}
