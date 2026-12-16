import type { LedgerEntry, RelationDirection, TransactionDTO } from './types'

export function balanceOf(profileId: string, entries: readonly LedgerEntry[]): number {
  let balance = 0
  for (const entry of entries) {
    if (entry.toProfileId === profileId) balance += entry.amount
    if (entry.fromProfileId === profileId) balance -= entry.amount
  }
  return balance
}

export function pairwiseNet(
  ownerId: string,
  otherId: string,
  entries: readonly LedgerEntry[],
): number {
  let net = 0
  for (const entry of entries) {
    if (entry.fromProfileId === ownerId && entry.toProfileId === otherId) net += entry.amount
    else if (entry.fromProfileId === otherId && entry.toProfileId === ownerId) net -= entry.amount
  }
  return net
}

export function relationDirection(netFromOwner: number): RelationDirection {
  if (netFromOwner > 0) return 'owes'
  if (netFromOwner < 0) return 'owed'
  return 'settled'
}

export function relationFor(
  ownerId: string,
  otherId: string,
  entries: readonly LedgerEntry[],
): { direction: RelationDirection; amount: number } {
  const net = pairwiseNet(ownerId, otherId, entries)
  return { direction: relationDirection(net), amount: Math.abs(net) }
}

export function reversalDraft(tx: Pick<TransactionDTO, 'from' | 'to' | 'amount'>): {
  fromProfileId: string
  toProfileId: string
  amount: number
} {
  return {
    fromProfileId: tx.to.id,
    toProfileId: tx.from.id,
    amount: tx.amount,
  }
}

export function canReverse(
  tx: Pick<TransactionDTO, 'confirmedAt' | 'reversesTransactionId'>,
  hasPendingOrConfirmedReversal: boolean,
): boolean {
  return (
    tx.confirmedAt !== null && tx.reversesTransactionId === null && !hasPendingOrConfirmedReversal
  )
}
