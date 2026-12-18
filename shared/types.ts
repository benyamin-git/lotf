export type Language = 'en' | 'fa'
export type FontMode = 'app' | 'system'
export type GlassMode = 'on' | 'off'
export type RelationDirection = 'owes' | 'owed' | 'settled'
export type RequestStatus = 'pending' | 'accepted' | 'declined' | 'cancelled'

export interface ProfileRef {
  id: string
  displayName: string | null
  removed: boolean
  hasAvatar: boolean
}

export interface LedgerEntry {
  fromProfileId: string
  toProfileId: string
  amount: number
}

export interface PairwiseRelation {
  direction: RelationDirection
  amount: number
}

export interface Relation extends PairwiseRelation {
  profile: ProfileRef
}

export interface TransactionDTO {
  id: string
  from: ProfileRef
  to: ProfileRef
  amount: number
  note: string
  createdAt: string
  confirmedAt: string | null
  recordedBy: ProfileRef
  confirmedBy: ProfileRef | null
  reversesTransactionId: string | null
  reversedByTransactionId: string | null
  reversible: boolean
}

export interface RequestDTO {
  id: string
  requester: ProfileRef
  from: ProfileRef
  amount: number
  note: string
  status: RequestStatus
  createdAt: string
  resolvedAt: string | null
}

interface RequestPendingBase {
  id: string
  profile: ProfileRef
  amount: number
  note: string
  createdAt: string
}

interface TransferPendingBase {
  id: string
  recordedBy: ProfileRef
  from: ProfileRef
  to: ProfileRef
  amount: number
  note: string
  createdAt: string
  reversesTransactionId: string | null
}

export type PendingItem =
  | ({ kind: 'request_received' } & RequestPendingBase)
  | ({ kind: 'request_sent' } & RequestPendingBase)
  | ({ kind: 'transfer_confirm' } & TransferPendingBase)
  | ({ kind: 'transfer_sent' } & TransferPendingBase)

export interface ProfileSummary {
  id: string
  displayName: string
  cardNumber: string | null
  hasAvatar: boolean
}

export interface ProfilePickerItem {
  id: string
  displayName: string
  hasAvatar: boolean
}

export interface ProfilesResponse {
  profiles: ProfilePickerItem[]
}

export interface ProfileDetail extends ProfileRef {
  cardNumber: string | null
  balance: number
}

export interface PeopleMember {
  profile: ProfileRef
  balance: number
  viewerRelation: PairwiseRelation | null
}

export interface HomeResponse {
  profile: ProfileSummary
  balance: number
  pending: PendingItem[]
}

export interface PeopleResponse {
  memberCount: number
  members: PeopleMember[]
}

export interface ProfileDetailResponse {
  profile: ProfileDetail
  relations: Relation[]
  history: TransactionDTO[]
}

export interface HistoryResponse {
  transactions: TransactionDTO[]
}

export interface UnlockResponse {
  deviceToken: string
}

export interface AuthProfileResponse {
  profile: ProfileSummary
  profileToken: string
}

export interface TransactionResponse {
  transaction: TransactionDTO
}

export interface RequestResponse {
  request: RequestDTO
}

export interface AcceptRequestResponse {
  request: RequestDTO
  transaction: TransactionDTO
}

export interface OkResponse {
  ok: true
}

export interface UpdateMeResponse {
  profile: ProfileSummary
}

export interface AvatarUploadResponse {
  hasAvatar: true
  updatedAt: string
}

export interface ApiErrorBody {
  error: {
    code: string
    message: string
  }
}
