import { balanceOf, canReverse, pairwiseNet, relationFor } from '../shared/ledger'
import type {
  HistoryResponse,
  HomeResponse,
  LedgerEntry,
  PendingItem,
  PeopleResponse,
  ProfileDetailResponse,
  ProfileRef,
  Relation,
  TransactionDTO,
} from '../shared/types'
import { ApiError } from './errors'
import {
  findProfileById,
  listActiveProfiles,
  toProfileRef,
  toProfileSummary,
  type ProfileRow,
} from './profiles'

interface TransactionRow {
  id: string
  from_profile_id: string
  to_profile_id: string
  amount: number
  note: string
  status: string
  created_by_profile_id: string
  confirmed_by_profile_id: string | null
  reverses_transaction_id: string | null
  request_id: string | null
  created_at: string
  resolved_at: string | null
  from_display_name: string
  from_removed_at: string | null
  from_avatar_key: string | null
  to_display_name: string
  to_removed_at: string | null
  to_avatar_key: string | null
  created_by_display_name: string
  created_by_removed_at: string | null
  created_by_avatar_key: string | null
  confirmed_by_display_name: string | null
  confirmed_by_removed_at: string | null
  confirmed_by_avatar_key: string | null
  reversed_by_transaction_id: string | null
}

interface RequestRow {
  id: string
  requester_profile_id: string
  from_profile_id: string
  amount: number
  note: string
  created_at: string
  requester_display_name: string
  requester_removed_at: string | null
  requester_avatar_key: string | null
  from_display_name: string
  from_removed_at: string | null
  from_avatar_key: string | null
}

const TRANSACTION_SELECT = `
  SELECT
    t.id, t.from_profile_id, t.to_profile_id, t.amount, t.note, t.status,
    t.created_by_profile_id, t.confirmed_by_profile_id, t.reverses_transaction_id,
    t.request_id, t.created_at, t.resolved_at,
    pf.display_name AS from_display_name,
    pf.removed_at AS from_removed_at,
    pf.avatar_key AS from_avatar_key,
    pt.display_name AS to_display_name,
    pt.removed_at AS to_removed_at,
    pt.avatar_key AS to_avatar_key,
    pc.display_name AS created_by_display_name,
    pc.removed_at AS created_by_removed_at,
    pc.avatar_key AS created_by_avatar_key,
    pcb.display_name AS confirmed_by_display_name,
    pcb.removed_at AS confirmed_by_removed_at,
    pcb.avatar_key AS confirmed_by_avatar_key,
    (SELECT r.id FROM transactions r
      WHERE r.reverses_transaction_id = t.id AND r.status IN ('pending', 'confirmed')
      ORDER BY r.rowid DESC LIMIT 1) AS reversed_by_transaction_id
  FROM transactions t
  JOIN profiles pf ON pf.id = t.from_profile_id
  JOIN profiles pt ON pt.id = t.to_profile_id
  JOIN profiles pc ON pc.id = t.created_by_profile_id
  LEFT JOIN profiles pcb ON pcb.id = t.confirmed_by_profile_id
`

const REQUEST_SELECT = `
  SELECT
    r.id, r.requester_profile_id, r.from_profile_id, r.amount, r.note, r.created_at,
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

export function joinedProfileRef(
  id: string,
  displayName: string,
  removedAt: string | null,
  avatarKey: string | null,
): ProfileRef {
  const removed = removedAt !== null
  return {
    id,
    displayName: removed ? null : displayName,
    removed,
    hasAvatar: !removed && avatarKey !== null,
  }
}

export function toTransactionDTO(row: TransactionRow): TransactionDTO {
  const confirmedAt = row.status === 'confirmed' ? row.resolved_at : null
  const reversedBy = row.reversed_by_transaction_id
  return {
    id: row.id,
    from: joinedProfileRef(
      row.from_profile_id,
      row.from_display_name,
      row.from_removed_at,
      row.from_avatar_key,
    ),
    to: joinedProfileRef(
      row.to_profile_id,
      row.to_display_name,
      row.to_removed_at,
      row.to_avatar_key,
    ),
    amount: row.amount,
    note: row.note,
    createdAt: row.created_at,
    confirmedAt,
    recordedBy: joinedProfileRef(
      row.created_by_profile_id,
      row.created_by_display_name,
      row.created_by_removed_at,
      row.created_by_avatar_key,
    ),
    confirmedBy:
      row.confirmed_by_profile_id === null
        ? null
        : joinedProfileRef(
            row.confirmed_by_profile_id,
            row.confirmed_by_display_name ?? '',
            row.confirmed_by_removed_at,
            row.confirmed_by_avatar_key,
          ),
    reversesTransactionId: row.reverses_transaction_id,
    reversedByTransactionId: reversedBy,
    reversible: canReverse(
      { confirmedAt, reversesTransactionId: row.reverses_transaction_id },
      reversedBy !== null,
    ),
  }
}

export async function fetchTransactionRowById(
  db: D1Database,
  id: string,
): Promise<TransactionRow | null> {
  return db.prepare(`${TRANSACTION_SELECT} WHERE t.id = ?`).bind(id).first<TransactionRow>()
}

export async function loadConfirmedEntries(db: D1Database): Promise<LedgerEntry[]> {
  const result = await db
    .prepare(
      "SELECT from_profile_id, to_profile_id, amount FROM transactions WHERE status = 'confirmed'",
    )
    .all<{ from_profile_id: string; to_profile_id: string; amount: number }>()
  return result.results.map((row) => ({
    fromProfileId: row.from_profile_id,
    toProfileId: row.to_profile_id,
    amount: row.amount,
  }))
}

export async function listConfirmedTransactions(
  db: D1Database,
  profileId?: string,
): Promise<TransactionDTO[]> {
  if (profileId) {
    const result = await db
      .prepare(
        `${TRANSACTION_SELECT}
         WHERE t.status = 'confirmed' AND (t.from_profile_id = ? OR t.to_profile_id = ?)
         ORDER BY t.created_at DESC, t.rowid DESC`,
      )
      .bind(profileId, profileId)
      .all<TransactionRow>()
    return result.results.map(toTransactionDTO)
  }
  const result = await db
    .prepare(
      `${TRANSACTION_SELECT}
       WHERE t.status = 'confirmed'
       ORDER BY t.created_at DESC, t.rowid DESC`,
    )
    .all<TransactionRow>()
  return result.results.map(toTransactionDTO)
}

function transferPendingItem(
  kind: 'transfer_confirm' | 'transfer_sent',
  row: TransactionRow,
): PendingItem {
  const tx = toTransactionDTO(row)
  return {
    kind,
    id: tx.id,
    recordedBy: tx.recordedBy,
    from: tx.from,
    to: tx.to,
    amount: tx.amount,
    note: tx.note,
    createdAt: tx.createdAt,
    reversesTransactionId: tx.reversesTransactionId,
  }
}

export async function listPendingItems(db: D1Database, profileId: string): Promise<PendingItem[]> {
  const pending: PendingItem[] = []

  const received = await db
    .prepare(`${REQUEST_SELECT} WHERE r.status = 'pending' AND r.from_profile_id = ?`)
    .bind(profileId)
    .all<RequestRow>()
  for (const row of received.results) {
    if (row.requester_removed_at !== null || row.from_removed_at !== null) continue
    pending.push({
      kind: 'request_received',
      id: row.id,
      profile: joinedProfileRef(
        row.requester_profile_id,
        row.requester_display_name,
        row.requester_removed_at,
        row.requester_avatar_key,
      ),
      amount: row.amount,
      note: row.note,
      createdAt: row.created_at,
    })
  }

  const sent = await db
    .prepare(`${REQUEST_SELECT} WHERE r.status = 'pending' AND r.requester_profile_id = ?`)
    .bind(profileId)
    .all<RequestRow>()
  for (const row of sent.results) {
    if (row.requester_removed_at !== null || row.from_removed_at !== null) continue
    pending.push({
      kind: 'request_sent',
      id: row.id,
      profile: joinedProfileRef(
        row.from_profile_id,
        row.from_display_name,
        row.from_removed_at,
        row.from_avatar_key,
      ),
      amount: row.amount,
      note: row.note,
      createdAt: row.created_at,
    })
  }

  const toConfirm = await db
    .prepare(`${TRANSACTION_SELECT} WHERE t.status = 'pending' AND t.from_profile_id = ?`)
    .bind(profileId)
    .all<TransactionRow>()
  for (const row of toConfirm.results) {
    if (
      row.from_removed_at !== null ||
      row.to_removed_at !== null ||
      row.created_by_removed_at !== null
    ) {
      continue
    }
    pending.push(transferPendingItem('transfer_confirm', row))
  }

  const sentTransfers = await db
    .prepare(
      `${TRANSACTION_SELECT}
       WHERE t.status = 'pending' AND t.created_by_profile_id = ? AND t.from_profile_id <> ?`,
    )
    .bind(profileId, profileId)
    .all<TransactionRow>()
  for (const row of sentTransfers.results) {
    if (
      row.from_removed_at !== null ||
      row.to_removed_at !== null ||
      row.created_by_removed_at !== null
    ) {
      continue
    }
    pending.push(transferPendingItem('transfer_sent', row))
  }

  return pending.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export async function getHome(db: D1Database, profile: ProfileRow): Promise<HomeResponse> {
  const entries = await loadConfirmedEntries(db)
  return {
    profile: toProfileSummary(profile),
    balance: balanceOf(profile.id, entries),
    pending: await listPendingItems(db, profile.id),
  }
}

export async function getPeople(db: D1Database, viewerId: string): Promise<PeopleResponse> {
  const rows = await listActiveProfiles(db)
  const entries = await loadConfirmedEntries(db)
  const members = rows.map((row) => ({
    profile: toProfileRef(row),
    balance: balanceOf(row.id, entries),
    viewerRelation: row.id === viewerId ? null : relationFor(row.id, viewerId, entries),
  }))
  return { memberCount: members.length, members }
}

export async function getProfileDetail(
  db: D1Database,
  ownerId: string,
): Promise<ProfileDetailResponse> {
  const owner = await findProfileById(db, ownerId)
  if (!owner || owner.removed_at !== null) {
    throw new ApiError(404, 'NOT_FOUND', 'Profile not found')
  }
  const entries = await loadConfirmedEntries(db)
  const relations: Relation[] = []
  for (const row of await listActiveProfiles(db)) {
    if (row.id === ownerId) continue
    relations.push({ profile: toProfileRef(row), ...relationFor(ownerId, row.id, entries) })
  }
  const removed = await db
    .prepare('SELECT * FROM profiles WHERE removed_at IS NOT NULL ORDER BY display_name_norm ASC')
    .all<ProfileRow>()
  for (const row of removed.results) {
    const relates = entries.some(
      (entry) =>
        (entry.fromProfileId === ownerId && entry.toProfileId === row.id) ||
        (entry.fromProfileId === row.id && entry.toProfileId === ownerId),
    )
    if (!relates) continue
    relations.push({ profile: toProfileRef(row), ...relationFor(ownerId, row.id, entries) })
  }
  return {
    profile: {
      ...toProfileRef(owner),
      cardNumber: owner.card_number,
      balance: balanceOf(ownerId, entries),
    },
    relations,
    history: await listConfirmedTransactions(db, ownerId),
  }
}

export async function getHistory(db: D1Database): Promise<HistoryResponse> {
  return { transactions: await listConfirmedTransactions(db) }
}

export function isRowRemoved(removedAt: string | null): boolean {
  return removedAt !== null
}

export { pairwiseNet }
