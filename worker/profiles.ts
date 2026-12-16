import type { ProfileRef, ProfileSummary } from '../shared/types'

export interface ProfileRow {
  id: string
  display_name: string
  display_name_norm: string
  card_number: string | null
  avatar_key: string | null
  avatar_updated_at: string | null
  pin_salt: string
  pin_hash: string
  pin_version: number
  removed_at: string | null
  created_at: string
  updated_at: string
}

export function findProfileById(db: D1Database, id: string): Promise<ProfileRow | null> {
  return db.prepare('SELECT * FROM profiles WHERE id = ?').bind(id).first<ProfileRow>()
}

export function findProfileByNameKey(
  db: D1Database,
  key: string,
  excludeId = '',
): Promise<ProfileRow | null> {
  return db
    .prepare(
      'SELECT * FROM profiles WHERE display_name_norm = ? AND removed_at IS NULL AND id <> ?',
    )
    .bind(key, excludeId)
    .first<ProfileRow>()
}

export async function listActiveProfiles(db: D1Database): Promise<ProfileRow[]> {
  const result = await db
    .prepare('SELECT * FROM profiles WHERE removed_at IS NULL ORDER BY display_name_norm ASC')
    .all<ProfileRow>()
  return result.results
}

export function isRemoved(row: Pick<ProfileRow, 'removed_at'>): boolean {
  return row.removed_at !== null
}

export function hasAvatar(row: Pick<ProfileRow, 'avatar_key' | 'removed_at'>): boolean {
  return row.removed_at === null && row.avatar_key !== null
}

export function toProfileRef(row: ProfileRow): ProfileRef {
  const removed = isRemoved(row)
  return {
    id: row.id,
    displayName: removed ? null : row.display_name,
    removed,
    hasAvatar: hasAvatar(row),
  }
}

export function toProfileSummary(row: ProfileRow): ProfileSummary {
  return {
    id: row.id,
    displayName: row.display_name,
    cardNumber: row.card_number,
    hasAvatar: hasAvatar(row),
  }
}

export function isUniqueNameError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return message.includes('UNIQUE') && message.includes('display_name_norm')
}
