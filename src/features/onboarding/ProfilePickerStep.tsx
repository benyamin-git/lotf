import { useCallback, useEffect, useState } from 'react'
import { ChevronRight, Plus } from 'lucide-react'
import { ApiError, listProfiles } from '../../api/client'
import { useSession } from '../../app/SessionProvider'
import { useI18n } from '../../i18n'
import type { TranslationKey } from '../../i18n'
import { apiErrorKey } from '../../lib/errors'
import { Button } from '../../ui/Button'
import { ProfileAvatar } from '../../ui/ProfileAvatar'
import type { WizardProfile } from './types'

interface ProfilePickerStepProps {
  onPick: (profile: WizardProfile) => void
  onNew: () => void
}

export function ProfilePickerStep({ onPick, onNew }: ProfilePickerStepProps) {
  const { t } = useI18n()
  const { serverUrl, deviceToken, changeServer } = useSession()
  const [profiles, setProfiles] = useState<WizardProfile[] | null>(null)
  const [errorKey, setErrorKey] = useState<TranslationKey | null>(null)

  const load = useCallback(async () => {
    if (!serverUrl || !deviceToken) return
    setProfiles(null)
    setErrorKey(null)
    try {
      const result = await listProfiles(serverUrl, deviceToken)
      setProfiles(result.profiles)
    } catch (error) {
      if (error instanceof ApiError && error.status === 401 && error.code === 'UNAUTHORIZED') {
        changeServer()
        return
      }
      setErrorKey(apiErrorKey(error))
    }
  }, [changeServer, deviceToken, serverUrl])

  useEffect(() => {
    void (async () => {
      await load()
    })()
  }, [load])

  return (
    <div className="wizard-body">
      <div>
        <h1 className="t-display">{t('picker.title')}</h1>
        <p className="t-prose muted">{t('picker.subtitle')}</p>
      </div>
      {errorKey ? (
        <div className="field">
          <span className="field-error" role="alert">
            {t(errorKey)}
          </span>
          <Button variant="tonal" onClick={() => void load()}>
            {t('action.retry')}
          </Button>
        </div>
      ) : profiles === null ? (
        <p className="t-micro muted">{t('loading')}</p>
      ) : (
        <>
          {profiles.length > 0 ? (
            <div className="group glass-sub">
              {profiles.map((profile) => (
                <button
                  key={profile.id}
                  type="button"
                  className="row row-btn"
                  onClick={() => onPick(profile)}
                >
                  <ProfileAvatar
                    profileId={profile.id}
                    hasAvatar={profile.hasAvatar}
                    displayName={profile.displayName}
                    token={deviceToken ?? ''}
                    serverUrl={serverUrl ?? ''}
                    size="sm"
                  />
                  <span className="row-main">
                    <span className="row-title">{profile.displayName}</span>
                  </span>
                  <span className="row-trail">
                    <ChevronRight className="icon flip-rtl" aria-hidden="true" />
                  </span>
                </button>
              ))}
            </div>
          ) : null}
          <button type="button" className="add-row" onClick={onNew}>
            <Plus className="icon" aria-hidden="true" />
            {t('picker.newProfile')}
          </button>
          <span className="helper">{t('picker.helper')}</span>
        </>
      )}
    </div>
  )
}
