import { describe, expect, it } from 'vitest'
import { balanceTone, displayNameOrRemoved, relationKey, relationTone } from './relation'

describe('relation helpers', () => {
  it('maps relation directions to one-word dictionary keys and tones', () => {
    expect(relationKey('owes')).toBe('relation.owes')
    expect(relationKey('owed')).toBe('relation.owed')
    expect(relationKey('settled')).toBe('relation.settled')
    expect(relationTone('owes')).toBe('loss')
    expect(relationTone('owed')).toBe('profit')
    expect(relationTone('settled')).toBe('muted')
  })

  it('maps balance signs to tones', () => {
    expect(balanceTone(-200)).toBe('loss')
    expect(balanceTone(150)).toBe('profit')
    expect(balanceTone(0)).toBe('muted')
  })

  it('uses the neutral removed label for absent names', () => {
    expect(displayNameOrRemoved('Nima', 'Removed member')).toBe('Nima')
    expect(displayNameOrRemoved(null, 'Removed member')).toBe('Removed member')
    expect(displayNameOrRemoved(null, 'عضو حذف‌شده')).toBe('عضو حذف‌شده')
  })
})
