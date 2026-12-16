import type { RelationDirection } from '../../shared/types'
import { useI18n } from '../i18n'
import { relationKey, relationTone } from './relation'

export function RelationTag({ direction }: { direction: RelationDirection }) {
  const { t } = useI18n()
  return (
    <span className={`relation-word ${relationTone(direction)}`}>{t(relationKey(direction))}</span>
  )
}
