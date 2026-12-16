import type { ReactNode } from 'react'
import { useI18n } from '../i18n'
import type { TransactionDTO } from '../../shared/types'
import { Chip } from './Chip'
import { ProfileAvatar } from './ProfileAvatar'

export interface FeedCardProps {
  transaction: TransactionDTO
  token: string
  serverUrl: string
  linkedTransaction?: TransactionDTO | null
  onSelect?: (transaction: TransactionDTO) => void
}

export function FeedCard({
  transaction: tx,
  token,
  serverUrl,
  linkedTransaction,
  onSelect,
}: FeedCardProps) {
  const { t, formatT, formatDateTime, formatFeedTime } = useI18n()
  const fromName = tx.from.displayName ?? t('member.removed')
  const toName = tx.to.displayName ?? t('member.removed')
  const isReversal = tx.reversesTransactionId !== null
  const reversal = linkedTransaction?.id === tx.reversedByTransactionId ? linkedTransaction : null
  const isReversed = reversal !== null && reversal.confirmedAt !== null

  let links: ReactNode = null
  if (isReversal) {
    const original = linkedTransaction?.id === tx.reversesTransactionId ? linkedTransaction : null
    const originalFrom = original?.from ?? tx.to
    const originalTo = original?.to ?? tx.from
    const originalRoute = t('feed.route', {
      from: originalFrom.displayName ?? t('member.removed'),
      to: originalTo.displayName ?? t('member.removed'),
    })
    const routeWithNote = original?.note ? `${originalRoute} · ${original.note}` : originalRoute
    links = (
      <div className="feed-links">
        <Chip tone="warning">{t('feed.reversal')}</Chip>
        <span className="t-micro muted">
          {t('transaction.reversalLink', { route: routeWithNote })}
        </span>
      </div>
    )
  } else if (isReversed) {
    const dateText = reversal ? (formatDateTime(reversal.createdAt).split(' · ')[0] ?? '') : ''
    links = (
      <div className="feed-links">
        <Chip tone="warning">{t('feed.reversed')}</Chip>
        {dateText ? (
          <span className="t-micro muted">
            {t('transaction.reversedByLink', { date: dateText })}
          </span>
        ) : null}
      </div>
    )
  }

  const body = (
    <>
      <span className="feed-top">
        <span className="feed-route">
          <ProfileAvatar
            profileId={tx.from.id}
            hasAvatar={tx.from.hasAvatar}
            displayName={tx.from.displayName}
            token={token}
            serverUrl={serverUrl}
            size="xs"
          />
          <span className="feed-name">{fromName}</span>
          <span className="feed-arrow" aria-hidden="true">
            {t('feed.connector')}
          </span>
          <ProfileAvatar
            profileId={tx.to.id}
            hasAvatar={tx.to.hasAvatar}
            displayName={tx.to.displayName}
            token={token}
            serverUrl={serverUrl}
            size="xs"
          />
          <span className="feed-name">{toName}</span>
        </span>
        <span className="amount num">
          <bdi dir="ltr">{formatT(tx.amount)}</bdi>
        </span>
      </span>
      {tx.note ? <span className="feed-note">{tx.note}</span> : null}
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
