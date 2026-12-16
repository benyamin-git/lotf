import { useCallback, useEffect, useState } from 'react'
import type { HistoryResponse, TransactionDTO } from '../../../shared/types'
import { ApiError, fetchHistory } from '../../api/client'
import { useSession } from '../../app/SessionProvider'
import { useRegisterRefresh } from '../../app/RefreshProvider'
import { useCachedResource } from '../../data/useCachedResource'
import { useI18n } from '../../i18n'
import { apiErrorKey } from '../../lib/errors'
import { Button } from '../../ui/Button'
import { Chip } from '../../ui/Chip'
import { EmptyState } from '../../ui/EmptyState'
import { FeedCard } from '../../ui/FeedCard'
import { ReverseSheet } from '../transactions/ReverseSheet'
import { TransactionDetailSheet } from '../transactions/TransactionDetailSheet'

export function HistoryPage() {
  const { t } = useI18n()
  const { serverUrl, profileToken, activeProfileId, invalidateProfileSession } = useSession()
  const [detailTx, setDetailTx] = useState<TransactionDTO | null>(null)
  const [reverseTx, setReverseTx] = useState<TransactionDTO | null>(null)

  const load = useCallback(() => {
    if (!serverUrl || !profileToken) return Promise.reject(new Error('No session'))
    return fetchHistory(serverUrl, profileToken)
  }, [profileToken, serverUrl])

  const { data, loading, error, offline, refetch } = useCachedResource<HistoryResponse>(
    activeProfileId ?? '',
    'history',
    load,
  )
  useRegisterRefresh(refetch)

  useEffect(() => {
    if (error instanceof ApiError && error.status === 401 && error.code === 'UNAUTHORIZED') {
      invalidateProfileSession()
    }
  }, [error, invalidateProfileSession])

  const handleReversed = useCallback(async () => {
    setReverseTx(null)
    setDetailTx(null)
    await refetch()
  }, [refetch])

  if (loading) {
    return (
      <p className="t-prose muted" role="status">
        {t('loading')}
      </p>
    )
  }

  if (!data) {
    return (
      <div className="section">
        <span className="field-error" role="alert">
          {t(apiErrorKey(error))}
        </span>
        <Button variant="tonal" onClick={() => void refetch()}>
          {t('action.retry')}
        </Button>
      </div>
    )
  }

  const byId = new Map(data.transactions.map((tx) => [tx.id, tx]))

  return (
    <>
      {offline ? (
        <section className="glass-sub offline-banner" aria-live="polite">
          <Chip tone="warning">{t('offline.title')}</Chip>
          <span className="t-micro muted">{t('offline.body')}</span>
        </section>
      ) : null}
      <div className="page-head">
        <h1 className="t-heading">{t('history.title')}</h1>
        <span className="t-micro muted">{t('history.subtitle')}</span>
      </div>
      {data.transactions.length === 0 ? (
        <EmptyState title={t('history.empty')} />
      ) : (
        <div className="feed-list">
          {data.transactions.map((tx) => {
            const linkedId = tx.reversesTransactionId ?? tx.reversedByTransactionId
            return (
              <FeedCard
                key={tx.id}
                transaction={tx}
                token={profileToken ?? ''}
                serverUrl={serverUrl ?? ''}
                linkedTransaction={linkedId ? (byId.get(linkedId) ?? null) : null}
                onSelect={setDetailTx}
              />
            )
          })}
        </div>
      )}
      {detailTx ? (
        <TransactionDetailSheet
          open
          transaction={detailTx}
          onClose={() => setDetailTx(null)}
          onReverse={(tx) => {
            setDetailTx(null)
            setReverseTx(tx)
          }}
        />
      ) : null}
      {reverseTx ? (
        <ReverseSheet
          open
          transaction={reverseTx}
          onClose={() => setReverseTx(null)}
          serverUrl={serverUrl ?? ''}
          profileToken={profileToken ?? ''}
          activeProfileId={activeProfileId ?? ''}
          offline={offline}
          onDone={handleReversed}
        />
      ) : null}
    </>
  )
}
