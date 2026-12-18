import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { Copy } from 'lucide-react'
import type { ProfileDetailResponse, TransactionDTO } from '../../../shared/types'
import { formatCardNumber } from '../../../shared/validation'
import { ApiError, fetchProfile } from '../../api/client'
import { useSession } from '../../app/SessionProvider'
import { useRegisterRefresh } from '../../app/RefreshProvider'
import { useCachedResource } from '../../data/useCachedResource'
import { useI18n } from '../../i18n'
import type { TranslationKey } from '../../i18n'
import { apiErrorKey } from '../../lib/errors'
import { Button } from '../../ui/Button'
import { Chip } from '../../ui/Chip'
import { EmptyState } from '../../ui/EmptyState'
import { BidiText } from '../../ui/BidiText'
import { FeedCard } from '../../ui/FeedCard'
import { ProfileAvatar } from '../../ui/ProfileAvatar'
import { ReverseSheet } from '../transactions/ReverseSheet'
import { TransactionDetailSheet } from '../transactions/TransactionDetailSheet'
import { RelationTag } from '../RelationTag'
import { balanceValueClass, relationTone } from '../relation'

export function ProfilePage() {
  const { id = '' } = useParams()
  const { t, formatT } = useI18n()
  const { serverUrl, profileToken, activeProfileId, invalidateProfileSession } = useSession()
  const [detailTx, setDetailTx] = useState<TransactionDTO | null>(null)
  const [reverseTx, setReverseTx] = useState<TransactionDTO | null>(null)
  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState<string | null>(null)

  const load = useCallback(() => {
    if (!serverUrl || !profileToken) return Promise.reject(new Error('No session'))
    return fetchProfile(serverUrl, profileToken, id)
  }, [id, profileToken, serverUrl])

  const { data, loading, error, offline, refetch } = useCachedResource<ProfileDetailResponse>(
    activeProfileId ?? '',
    `profile:${id}`,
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
    if (error instanceof ApiError && error.status === 404) {
      return (
        <EmptyState title={t('profile.notFound')}>
          <Link to="/people" className="btn btn-tonal glass-tint btn-block">
            {t('nav.people')}
          </Link>
        </EmptyState>
      )
    }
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

  const { profile, relations, history } = data
  const name = profile.displayName ?? t('member.removed')
  const balanceNoteKey: TranslationKey =
    profile.balance < 0
      ? 'profile.owesNote'
      : profile.balance > 0
        ? 'profile.owedNote'
        : 'profile.settledNote'
  const balanceNoteVars: Record<string, string> =
    profile.balance === 0 ? {} : { name, amount: formatT(Math.abs(profile.balance)) }

  async function copyCard() {
    if (!profile.cardNumber) return
    setCopyError(null)
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable')
      await navigator.clipboard.writeText(formatCardNumber(profile.cardNumber))
      setCopied(true)
    } catch {
      setCopied(false)
      setCopyError(t('profile.copyFailed'))
    }
  }

  const byId = new Map(history.map((tx) => [tx.id, tx]))

  return (
    <>
      {offline ? (
        <section className="glass-sub offline-banner" aria-live="polite">
          <Chip tone="warning">{t('offline.title')}</Chip>
          <span className="t-micro muted">{t('offline.body')}</span>
        </section>
      ) : null}
      <section className="accent-panel profile-hero">
        <div className="profile-hero-top">
          <ProfileAvatar
            profileId={profile.id}
            hasAvatar={profile.hasAvatar}
            displayName={profile.displayName}
            token={profileToken ?? ''}
            serverUrl={serverUrl ?? ''}
            size="lg"
          />
          <div className="profile-names">
            <h1 className="t-heading">{name}</h1>
            <span className="t-micro muted">{t('profile.member')}</span>
          </div>
        </div>
        <div className="card-line">
          <div className="card-meta">
            <span className="t-label muted">{t('people.bankCard')}</span>
            {profile.cardNumber ? (
              <span className="card-number num">
                <bdi dir="ltr">{formatCardNumber(profile.cardNumber)}</bdi>
              </span>
            ) : (
              <span className="t-micro muted">{t('people.noCard')}</span>
            )}
          </div>
          {profile.cardNumber ? (
            <button
              type="button"
              className="icon-btn"
              aria-label={copied ? t('profile.copied') : t('profile.copyCard', { name })}
              onClick={() => void copyCard()}
            >
              <Copy className="icon" aria-hidden="true" strokeWidth={1.75} />
            </button>
          ) : null}
        </div>
        {copied ? (
          <span className="t-micro profit" role="status">
            {t('profile.copied')}
          </span>
        ) : null}
        {copyError ? (
          <span className="t-micro loss" role="alert">
            {copyError}
          </span>
        ) : null}
        <div className="balance-block">
          <span className="t-label muted">{t('profile.overallBalance')}</span>
          <span className={`t-numeric num ${balanceValueClass(profile.balance)}`}>
            <bdi dir="ltr">{formatT(profile.balance, { sign: true })}</bdi>
          </span>
          <span className="t-micro muted">
            <BidiText k={balanceNoteKey} vars={balanceNoteVars} ltr={['amount']} />
          </span>
        </div>
      </section>
      <section className="section">
        <div className="section-head">
          <div className="section-title">
            <span className="t-label">{t('profile.relativeBalances')}</span>
          </div>
        </div>
        <div className="group glass-sub">
          {relations.map((relation) => {
            const relationName = relation.profile.displayName ?? t('member.removed')
            const settled = relation.direction === 'settled'
            const signedAmount =
              relation.direction === 'owes'
                ? -relation.amount
                : relation.direction === 'owed'
                  ? relation.amount
                  : 0
            return (
              <div key={relation.profile.id} className="row">
                <ProfileAvatar
                  profileId={relation.profile.id}
                  hasAvatar={relation.profile.hasAvatar}
                  displayName={relation.profile.displayName}
                  token={profileToken ?? ''}
                  serverUrl={serverUrl ?? ''}
                  size="sm"
                />
                <div className="row-main">
                  <span className={`row-title${settled ? ' muted' : ''}`}>
                    <bdi>{relationName}</bdi>
                  </span>
                </div>
                <span className="row-trail">
                  <RelationTag direction={relation.direction} />
                  <span
                    className={`relation-amount num${settled ? ' muted' : ` ${relationTone(relation.direction)}`}`}
                  >
                    <bdi dir="ltr">{formatT(signedAmount, { sign: true })}</bdi>
                  </span>
                </span>
              </div>
            )
          })}
        </div>
      </section>
      <section className="section">
        <div className="section-head">
          <div className="section-title">
            <span className="t-label">{t('profile.history')}</span>
          </div>
        </div>
        {history.length === 0 ? (
          <EmptyState title={t('history.empty')} />
        ) : (
          <div className="feed-list">
            {history.map((tx) => {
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
      </section>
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
