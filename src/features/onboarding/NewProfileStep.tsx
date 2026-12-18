import { useState } from 'react'
import { ApiError, createProfile } from '../../api/client'
import { useSession } from '../../app/SessionProvider'
import { useI18n } from '../../i18n'
import { normalizeDigits, normalizeDisplayName, parsePin } from '../../../shared/validation'
import { apiErrorKey } from '../../lib/errors'
import { Button } from '../../ui/Button'
import { Field } from '../../ui/Field'

interface NewProfileStepProps {
  onCreated: () => void
}

export function NewProfileStep({ onCreated }: NewProfileStepProps) {
  const { t } = useI18n()
  const { serverUrl, deviceToken, storeProfileSession, changeServer } = useSession()
  const [name, setName] = useState('')
  const [pin, setPin] = useState('')
  const [nameError, setNameError] = useState<string | null>(null)
  const [pinError, setPinError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function submit() {
    if (!serverUrl || !deviceToken || submitting) return
    setNameError(null)
    setPinError(null)
    setFormError(null)
    let normalizedName: string
    try {
      normalizedName = normalizeDisplayName(name)
    } catch {
      setNameError(t(name.trim().length === 0 ? 'form.nameRequired' : 'form.nameInvalid'))
      return
    }
    const parsedPin = parsePin(pin)
    if (!parsedPin) {
      setPinError(t('form.pinInvalid'))
      return
    }
    setSubmitting(true)
    try {
      const result = await createProfile(serverUrl, deviceToken, {
        displayName: normalizedName,
        pin: parsedPin,
      })
      storeProfileSession(result.profileToken, result.profile.id, result.profile)
      onCreated()
    } catch (error) {
      if (error instanceof ApiError && error.status === 401 && error.code === 'UNAUTHORIZED') {
        changeServer()
        return
      }
      if (error instanceof ApiError && error.code === 'NAME_TAKEN') {
        setNameError(t('errors.nameTaken'))
        return
      }
      setFormError(t(apiErrorKey(error)))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <div className="wizard-body">
        <div>
          <h1 className="t-display">{t('newProfile.title')}</h1>
          <p className="t-prose muted">{t('newProfile.subtitle')}</p>
        </div>
        <Field
          htmlFor="wizard-new-name"
          label={t('newProfile.nameLabel')}
          helper={t('newProfile.nameHelper')}
          error={nameError}
        >
          {({ describedBy, invalid }) => (
            <input
              id="wizard-new-name"
              className={`input glass-field${invalid ? ' invalid' : ''}`}
              type="text"
              autoComplete="off"
              value={name}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              onChange={(event) => {
                setName(event.target.value)
                if (nameError) setNameError(null)
              }}
            />
          )}
        </Field>
        <Field
          htmlFor="wizard-new-pin"
          label={t('newProfile.pinLabel')}
          helper={t('newProfile.pinHelper')}
          error={pinError}
        >
          {({ describedBy, invalid }) => (
            <input
              id="wizard-new-pin"
              className={`input glass-field num${invalid ? ' invalid' : ''}`}
              type="password"
              inputMode="numeric"
              autoComplete="new-password"
              value={pin}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              onChange={(event) => {
                setPin(normalizeDigits(event.target.value).replace(/\D/g, '').slice(0, 6))
                if (pinError) setPinError(null)
              }}
            />
          )}
        </Field>
        {formError ? (
          <span className="field-error" role="alert">
            {formError}
          </span>
        ) : null}
      </div>
      <div className="wizard-foot">
        <Button block disabled={submitting} onClick={() => void submit()}>
          {t('wizard.continue')}
        </Button>
      </div>
    </>
  )
}
