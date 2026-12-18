import type { ReactNode } from 'react'
import { useI18n } from '../i18n'
import type { TransactionDTO } from '../../shared/types'
import { BidiText } from './BidiText'
import { Chip } from './Chip'

export interface FeedCardProps {
  transaction: TransactionDTO
  token: string
  serverUrl: string
  linkedTransaction?: TransactionDTO | null
  onSelect?: (transaction: TransactionDTO) => void
}

export function FeedCard({ transaction: tx, linkedTransaction, onSelect }: FeedCardProps) {
  const { t, formatT, formatDateTime, formatFeedTime } = useI18n()
  const fromName = tx.from.displayName ?? t('member.removed')
  const toName = tx.to.displayName ?? t('member.removed')
  const isReversal = tx.reversesTransactionId !== null
  const reversal = linkedTransaction?.id === tx.reversedByTransactionId ? linkedTransaction : null
  const isReversed = reversal !== null && reversal.confirmedAt !== null

  let links: ReactNode = null
  if (isReversal) {
    const original = linkedTransaction?.id === tx.reversesTransactionId ? linkedTransaction : null
    const originalFromName = original?.from.displayName ?? t('member.removed')
    const originalToName = original?.to.displayName ?? t('member.removed')
    links = (
      <span className="feed-citation t-micro muted">
        {t('feed.reversal')}{' '}
        <BidiText
          k="transaction.reversalLink"
          vars={{
            route: (
              <BidiText k="feed.route" vars={{ from: originalFromName, to: originalToName }} />
            ),
          }}
        />
        {original?.note ? (
          <>
            {' '}
            <bdi>“{original.note}”</bdi>
          </>
        ) : null}
      </span>
    )
  } else if (isReversed) {
    const dateText = reversal ? (formatDateTime(reversal.createdAt).split(' · ')[0] ?? '') : ''
    links = dateText ? (
      <span className="feed-citation t-micro muted">
        <BidiText k="transaction.reversedByLink" vars={{ date: dateText }} />
      </span>
    ) : null
  }

  const body = (
    <>
      <span className="feed-top">
        <span className="feed-route">
          <BidiText k="feed.route" vars={{ from: fromName, to: toName }} />
        </span>
        <span className="amount num">
          <bdi dir="ltr">{formatT(tx.amount)}</bdi>
        </span>
      </span>
      {tx.note ? (
        <span className="feed-note">
          <bdi>{tx.note}</bdi>
        </span>
      ) : null}
      {links}
      <span className="feed-foot">
        <span className="t-micro muted">{formatFeedTime(tx.createdAt)}</span>
        {isReversed ? (
          <Chip>{t('feed.reversed')}</Chip>
        ) : (
          <Chip tone="profit">{t('feed.confirmed')}</Chip>
        )}
      </span>
    </>
  )

  if (onSelect) {
    return (
      <button
        type="button"
        className="feed-card glass-sub feed-card-btn"
        onClick={() => onSelect(tx)}
      >
        {body}
      </button>
    )
  }
  return <article className="feed-card glass-sub">{body}</article>
}
