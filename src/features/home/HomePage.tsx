import { useCallback, useEffect, useState } from 'react'
import { ArrowDownToLine, ArrowLeftRight } from 'lucide-react'
import type { HomeResponse } from '../../../shared/types'
import { ApiError, fetchHome } from '../../api/client'
import { useSession } from '../../app/SessionProvider'
import { useRegisterRefresh } from '../../app/RefreshProvider'
import { useCachedResource } from '../../data/useCachedResource'
import { useI18n } from '../../i18n'
import { apiErrorKey } from '../../lib/errors'
import { Button } from '../../ui/Button'
import { Chip } from '../../ui/Chip'
import { EmptyState } from '../../ui/EmptyState'
import { ProfileAvatar } from '../../ui/ProfileAvatar'
import { RequestSheet } from '../transactions/RequestSheet'
import { TransferSheet } from '../transactions/TransferSheet'
import { PendingCard } from './PendingCard'

type SheetKind = 'transfer' | 'request' | null

export function HomePage() {
  const { t, formatT } = useI18n()
  const {
    serverUrl,
    profileToken,
    activeProfileId,
    invalidateProfileSession,
    updateActiveProfile,
  } = useSession()
  const [sheet, setSheet] = useState<SheetKind>(null)

  const load = useCallback(() => {
    if (!serverUrl || !profileToken) return Promise.reject(new Error('No session'))
    return fetchHome(serverUrl, profileToken)
  }, [profileToken, serverUrl])

  const { data, loading, error, offline, refetch } = useCachedResource<HomeResponse>(
    activeProfileId ?? '',
    'home',
    load,
  )
  useRegisterRefresh(refetch)
  const homeProfile = data?.profile

  useEffect(() => {
    if (homeProfile) updateActiveProfile(homeProfile)
  }, [homeProfile, updateActiveProfile])

  useEffect(() => {
    if (error instanceof ApiError && error.status === 401 && error.code === 'UNAUTHORIZED') {
      invalidateProfileSession()
    }
  }, [error, invalidateProfileSession])

  const handleChanged = useCallback(async () => {
    setSheet(null)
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

  const balance = data.balance
  const balanceHint =
    balance > 0 ? t('home.positiveHint') : balance < 0 ? t('home.negativeHint') : t('home.zeroHint')
  const pending = data.pending

  return (
    <>
      <h1 className="visually-hidden">{t('nav.home')}</h1>
      {offline ? (
        <section className="glass-sub offline-banner" aria-live="polite">
          <Chip tone="warning">{t('offline.title')}</Chip>
          <span className="t-micro muted">{t('offline.body')}</span>
        </section>
      ) : null}
      <section className="profile-strip">
        <ProfileAvatar
          profileId={data.profile.id}
          hasAvatar={data.profile.hasAvatar}
          displayName={data.profile.displayName}
          token={profileToken ?? ''}
          serverUrl={serverUrl ?? ''}
        />
        <div className="txt">
          <div className="t-title">{data.profile.displayName}</div>
          <div className="t-micro muted">{t('home.signedIn')}</div>
        </div>
      </section>
      <section className="glass-panel accent-panel hero-panel">
        <span className="t-label muted">{t('home.yourBalance')}</span>
        <span
          className={`t-numeric num${balance < 0 ? ' loss' : ' accent-value'}`}
          data-testid="home-balance"
        >
          <bdi dir="ltr">{formatT(balance, { sign: true })}</bdi>
        </span>
        <span className={`t-micro${balance < 0 ? ' loss' : ' muted'}`}>{balanceHint}</span>
      </section>
      <div className="btn-row">
        <Button disabled={offline} onClick={() => setSheet('transfer')}>
          <ArrowLeftRight className="icon" aria-hidden="true" strokeWidth={1.75} />
          {t('home.transfer')}
        </Button>
        <Button variant="tonal" disabled={offline} onClick={() => setSheet('request')}>
          <ArrowDownToLine className="icon" aria-hidden="true" strokeWidth={1.75} />
          {t('home.request')}
        </Button>
      </div>
      <section className="section">
        <div className="section-head">
          <div className="section-title">
            <span className="t-label">{t('home.attention')}</span>
            {pending.length > 0 ? <span className="count">{pending.length}</span> : null}
          </div>
        </div>
        {pending.length === 0 ? (
          <EmptyState title={t('home.quietTitle')} body={t('home.quietBody')} />
        ) : (
          <div className="feed-list">
            {pending.map((item) => (
              <PendingCard
                key={`${item.kind}-${item.id}`}
                item={item}
                serverUrl={serverUrl ?? ''}
                profileToken={profileToken ?? ''}
                offline={offline}
                onChanged={handleChanged}
              />
            ))}
          </div>
        )}
      </section>
      {sheet === 'transfer' ? (
        <TransferSheet
          open
          onClose={() => setSheet(null)}
          serverUrl={serverUrl ?? ''}
          profileToken={profileToken ?? ''}
          activeProfile={data.profile}
          offline={offline}
          onDone={handleChanged}
        />
      ) : null}
      {sheet === 'request' ? (
        <RequestSheet
          open
          onClose={() => setSheet(null)}
          serverUrl={serverUrl ?? ''}
          profileToken={profileToken ?? ''}
          activeProfile={data.profile}
          offline={offline}
          onDone={handleChanged}
        />
      ) : null}
    </>
  )
}
