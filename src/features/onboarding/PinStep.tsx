import { useState } from 'react'
import { useNavigate } from 'react-router'
import { ApiError, unlockProfile } from '../../api/client'
import { useSession } from '../../app/SessionProvider'
import { useI18n } from '../../i18n'
import type { TranslationKey } from '../../i18n'
import { apiErrorKey } from '../../lib/errors'
import { BidiText } from '../../ui/BidiText'
import { Button } from '../../ui/Button'
import { PinPad } from '../../ui/PinPad'
import { ProfileAvatar } from '../../ui/ProfileAvatar'
import type { WizardProfile } from './types'

interface PinStepProps {
  profile: WizardProfile
}

export function PinStep({ profile }: PinStepProps) {
  const { t } = useI18n()
  const { serverUrl, deviceToken, setActiveProfile, changeServer } = useSession()
  const navigate = useNavigate()
  const [pin, setPin] = useState('')
  const [errorKey, setErrorKey] = useState<TranslationKey | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function submit() {
    if (!serverUrl || !deviceToken || submitting) return
    if (pin.length < 4 || pin.length > 6) return
    setSubmitting(true)
    setErrorKey(null)
    try {
      const result = await unlockProfile(serverUrl, deviceToken, profile.id, pin)
      setActiveProfile(result.profileToken, result.profile.id, result.profile)
      navigate('/home', { replace: true })
    } catch (error) {
      if (error instanceof ApiError && error.status === 401 && error.code === 'UNAUTHORIZED') {
        changeServer()
        return
      }
      setErrorKey(apiErrorKey(error, 'pin.wrong'))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <div className="wizard-body">
        <div>
          <h1 className="t-display">{t('pin.title')}</h1>
          <p className="t-prose muted">
            <BidiText k="pin.subtitle" vars={{ name: profile.displayName }} />
          </p>
        </div>
        <div className="who-row">
          <ProfileAvatar
            profileId={profile.id}
            hasAvatar={profile.hasAvatar}
            displayName={profile.displayName}
            token={deviceToken ?? ''}
            serverUrl={serverUrl ?? ''}
          />
          <div className="txt">
            <span className="t-title">
              <bdi>{profile.displayName}</bdi>
            </span>
            <span className="t-micro muted">{t('pin.profilePin')}</span>
          </div>
        </div>
        <PinPad
          value={pin}
          onChange={(next) => {
            setPin(next)
            if (errorKey) setErrorKey(null)
          }}
          maxLength={6}
          error={errorKey ? t(errorKey) : null}
          disabled={submitting}
        />
      </div>
      <div className="wizard-foot">
        <Button
          block
          disabled={submitting || pin.length < 4 || pin.length > 6}
          onClick={() => void submit()}
        >
          {t('wizard.continue')}
        </Button>
      </div>
    </>
  )
}
