import type { ProfileRef, TransactionDTO } from '../../../shared/types'
import { useI18n } from '../../i18n'
import { Button } from '../../ui/Button'
import { Chip } from '../../ui/Chip'
import { Sheet } from '../../ui/Sheet'

export interface TransactionDetailSheetProps {
  open: boolean
  onClose: () => void
  transaction: TransactionDTO | null
  onReverse: (transaction: TransactionDTO) => void
}

export function TransactionDetailSheet({
  open,
  onClose,
  transaction,
  onReverse,
}: TransactionDetailSheetProps) {
  const { t, formatT, formatDateTime } = useI18n()
  if (!open || !transaction) return null
  const name = (ref: ProfileRef) => ref.displayName ?? t('member.removed')
  const route = t('feed.route', { from: name(transaction.from), to: name(transaction.to) })

  return (
    <Sheet
      open={open}
      title={t('transaction.title')}
      onClose={onClose}
      footer={
        transaction.reversible ? (
          <Button block onClick={() => onReverse(transaction)}>
            {t('transaction.reverse')}
          </Button>
        ) : undefined
      }
    >
      <div className="glass-sub sheet-summary">
        <span className="t-label muted">{t('transaction.confirmedTransfer')}</span>
        <span className="summary-route">{route}</span>
        <span className="t-numeric primary-text num summary-amount">
          <bdi dir="ltr">{formatT(transaction.amount)}</bdi>
        </span>
        {transaction.note ? <p className="summary-note">{transaction.note}</p> : null}
      </div>
      <div className="group">
        <div className="row">
          <div className="row-main">
            <span className="row-sub">{t('transaction.recordedBy')}</span>
            <span className="row-title">{name(transaction.recordedBy)}</span>
          </div>
        </div>
        <div className="row">
          <div className="row-main">
            <span className="row-sub">{t('transaction.date')}</span>
            <span className="row-title">{formatDateTime(transaction.createdAt)}</span>
          </div>
        </div>
        <div className="row">
          <div className="row-main">
            <span className="row-sub">{t('transaction.confirmedBy')}</span>
            <span className="row-title">
              {transaction.confirmedBy ? name(transaction.confirmedBy) : '—'}
            </span>
          </div>
          <span className="row-trail">
            <Chip tone="profit">{t('feed.confirmed')}</Chip>
          </span>
        </div>
      </div>
    </Sheet>
  )
}
