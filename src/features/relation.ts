import type { RelationDirection } from '../../shared/types'
import type { TranslationKey } from '../i18n'

export type Tone = 'loss' | 'profit' | 'muted'

export function relationKey(direction: RelationDirection): TranslationKey {
  switch (direction) {
    case 'owes':
      return 'relation.owes'
    case 'owed':
      return 'relation.owed'
    case 'settled':
      return 'relation.settled'
  }
}

export function relationTone(direction: RelationDirection): Tone {
  switch (direction) {
    case 'owes':
      return 'loss'
    case 'owed':
      return 'profit'
    case 'settled':
      return 'muted'
  }
}

export function balanceTone(amount: number): Tone {
  if (amount < 0) return 'loss'
  if (amount > 0) return 'profit'
  return 'muted'
}

export function displayNameOrRemoved(displayName: string | null, removedLabel: string): string {
  return displayName ?? removedLabel
}
