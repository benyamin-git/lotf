import { describe, expect, it } from 'vitest'
import {
  balanceOf,
  canReverse,
  pairwiseNet,
  relationDirection,
  relationFor,
  reversalDraft,
} from './ledger'
import type { LedgerEntry, TransactionDTO } from './types'

const MANI_TO_BENYAMIN: LedgerEntry[] = [
  { fromProfileId: 'mani', toProfileId: 'benyamin', amount: 200 },
]

describe('balanceOf', () => {
  it('decreases the debtor and increases the creditor (Mani → Benyamin 200)', () => {
    expect(balanceOf('mani', MANI_TO_BENYAMIN)).toBe(-200)
    expect(balanceOf('benyamin', MANI_TO_BENYAMIN)).toBe(200)
    expect(balanceOf('mani', MANI_TO_BENYAMIN) + balanceOf('benyamin', MANI_TO_BENYAMIN)).toBe(0)
  })

  it('returns to zero after the payback transfer', () => {
    const entries: LedgerEntry[] = [
      ...MANI_TO_BENYAMIN,
      { fromProfileId: 'benyamin', toProfileId: 'mani', amount: 200 },
    ]
    expect(balanceOf('mani', entries)).toBe(0)
    expect(balanceOf('benyamin', entries)).toBe(0)
  })

  it('sums incoming minus outgoing across many entries and stays zero-sum', () => {
    const entries: LedgerEntry[] = [
      { fromProfileId: 'sara', toProfileId: 'nima', amount: 100 },
      { fromProfileId: 'kian', toProfileId: 'nima', amount: 50 },
      { fromProfileId: 'nima', toProfileId: 'sara', amount: 30 },
    ]
    expect(balanceOf('nima', entries)).toBe(120)
    expect(balanceOf('sara', entries)).toBe(-70)
    expect(balanceOf('kian', entries)).toBe(-50)
    const total = ['sara', 'nima', 'kian'].reduce((sum, id) => sum + balanceOf(id, entries), 0)
    expect(total).toBe(0)
  })

  it('is zero for an unknown profile or empty ledger', () => {
    expect(balanceOf('ghost', MANI_TO_BENYAMIN)).toBe(0)
    expect(balanceOf('mani', [])).toBe(0)
  })
})

describe('pairwiseNet / relationDirection / relationFor', () => {
  it('reports a positive net when the owner owes the other person', () => {
    expect(pairwiseNet('mani', 'benyamin', MANI_TO_BENYAMIN)).toBe(200)
    expect(pairwiseNet('benyamin', 'mani', MANI_TO_BENYAMIN)).toBe(-200)
    expect(relationDirection(200)).toBe('owes')
    expect(relationFor('mani', 'benyamin', MANI_TO_BENYAMIN)).toEqual({
      direction: 'owes',
      amount: 200,
    })
  })

  it('nets both directions and ignores third-party entries for the pair', () => {
    const entries: LedgerEntry[] = [
      { fromProfileId: 'mani', toProfileId: 'benyamin', amount: 200 },
      { fromProfileId: 'benyamin', toProfileId: 'mani', amount: 70 },
      { fromProfileId: 'mani', toProfileId: 'kian', amount: 999 },
      { fromProfileId: 'kian', toProfileId: 'benyamin', amount: 40 },
    ]
    expect(pairwiseNet('mani', 'benyamin', entries)).toBe(130)
    expect(pairwiseNet('benyamin', 'mani', entries)).toBe(-130)
    expect(relationFor('benyamin', 'mani', entries)).toEqual({ direction: 'owed', amount: 130 })
    expect(relationFor('mani', 'kian', entries)).toEqual({ direction: 'owes', amount: 999 })
    expect(relationFor('benyamin', 'kian', entries)).toEqual({ direction: 'owed', amount: 40 })
  })

  it('is settled at zero', () => {
    const entries: LedgerEntry[] = [
      { fromProfileId: 'a', toProfileId: 'b', amount: 50 },
      { fromProfileId: 'b', toProfileId: 'a', amount: 50 },
    ]
    expect(pairwiseNet('a', 'b', entries)).toBe(0)
    expect(relationDirection(0)).toBe('settled')
    expect(relationFor('a', 'b', entries)).toEqual({ direction: 'settled', amount: 0 })
  })
})

describe('reversalDraft', () => {
  const tx: Pick<TransactionDTO, 'from' | 'to' | 'amount'> = {
    from: { id: 'nima', displayName: 'Nima', removed: false, hasAvatar: false },
    to: { id: 'sara', displayName: 'Sara', removed: false, hasAvatar: false },
    amount: 200,
  }

  it('builds the opposite-direction entry with the same amount', () => {
    expect(reversalDraft(tx)).toEqual({
      fromProfileId: 'sara',
      toProfileId: 'nima',
      amount: 200,
    })
  })
})

describe('canReverse', () => {
  const base = { confirmedAt: '2026-12-16T10:00:00.000Z', reversesTransactionId: null }

  it('allows a confirmed non-reversal entry with no active reversal', () => {
    expect(canReverse(base, false)).toBe(true)
  })

  it('rejects pending entries, reversal entries, and entries with an active reversal', () => {
    expect(canReverse({ ...base, confirmedAt: null }, false)).toBe(false)
    expect(canReverse({ ...base, reversesTransactionId: 'original' }, false)).toBe(false)
    expect(canReverse(base, true)).toBe(false)
  })
})
