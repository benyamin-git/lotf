import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { ChevronRight, Plus } from 'lucide-react'
import type { PeopleResponse } from '../../../shared/types'
import { ApiError, fetchPeople } from '../../api/client'
import { useSession } from '../../app/SessionProvider'
import { useRegisterRefresh } from '../../app/RefreshProvider'
import { useCachedResource } from '../../data/useCachedResource'
import { useI18n } from '../../i18n'
import { apiErrorKey } from '../../lib/errors'
import { toLocaleDigits } from '../../lib/format'
import { Button } from '../../ui/Button'
import { Chip } from '../../ui/Chip'
import { EmptyState } from '../../ui/EmptyState'
import { ProfileAvatar } from '../../ui/ProfileAvatar'
import { ProfileSwitcherSheet } from '../profiles/ProfileSwitcherSheet'
import { RelationTag } from '../RelationTag'
import { balanceTone, relationFromBalance } from '../relation'

export function PeoplePage() {
  const { t, lang, formatT } = useI18n()
  const { serverUrl, profileToken, activeProfileId, invalidateProfileSession } = useSession()
  const [newProfileOpen, setNewProfileOpen] = useState(false)

  const load = useCallback(() => {
    if (!serverUrl || !profileToken) return Promise.reject(new Error('No session'))
    return fetchPeople(serverUrl, profileToken)
  }, [profileToken, serverUrl])

  const { data, loading, error, offline, refetch } = useCachedResource<PeopleResponse>(
    activeProfileId ?? '',
    'people',
    load,
  )
  useRegisterRefresh(refetch)

  useEffect(() => {
    if (error instanceof ApiError && error.status === 401 && error.code === 'UNAUTHORIZED') {
      invalidateProfileSession()
    }
  }, [error, invalidateProfileSession])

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

  const others = data.members.filter((member) => member.profile.id !== activeProfileId)

  return (
    <>
      {offline ? (
        <section className="glass-sub offline-banner" aria-live="polite">
          <Chip tone="warning">{t('offline.title')}</Chip>
          <span className="t-micro muted">{t('offline.body')}</span>
        </section>
      ) : null}
      <div className="page-head">
        <h1 className="t-heading">{t('people.title')}</h1>
        <span className="t-micro muted">
          {t(others.length === 1 ? 'people.subtitleOne' : 'people.subtitle', {
            count: toLocaleDigits(others.length, lang),
          })}
        </span>
      </div>
      {others.length === 0 ? (
        <EmptyState title={t('people.empty')} />
      ) : (
        <div className="group glass-sub">
          {others.map((member) => {
            const name = member.profile.displayName ?? t('member.removed')
            const tone = balanceTone(member.balance)
            const direction = relationFromBalance(member.balance)
            return (
              <Link
                key={member.profile.id}
                to={`/people/${member.profile.id}`}
                className="row row-btn two-line"
              >
                <ProfileAvatar
                  profileId={member.profile.id}
                  hasAvatar={member.profile.hasAvatar}
                  displayName={member.profile.displayName}
                  token={profileToken ?? ''}
                  serverUrl={serverUrl ?? ''}
                />
                <span className="row-main">
                  <span className="row-title">
                    <bdi>{name}</bdi>
                  </span>
                  <span className="row-sub">
                    <RelationTag direction={direction} />
                  </span>
                </span>
                <span className="row-trail">
                  <span className={`amount ${tone === 'muted' ? 'muted' : tone} num`}>
                    <bdi dir="ltr">{formatT(member.balance, { sign: true })}</bdi>
                  </span>
                  <ChevronRight className="icon flip-rtl" aria-hidden="true" />
                </span>
              </Link>
            )
          })}
        </div>
      )}
      <button
        type="button"
        className="add-row"
        disabled={offline}
        onClick={() => setNewProfileOpen(true)}
      >
        <Plus className="icon" aria-hidden="true" />
        {t('people.newProfile')}
      </button>
      <span className="helper">{t('people.helper')}</span>
      {newProfileOpen ? (
        <ProfileSwitcherSheet open initialMode="new" onClose={() => setNewProfileOpen(false)} />
      ) : null}
    </>
  )
}
