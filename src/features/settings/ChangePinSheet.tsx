import { useState } from 'react'
import { normalizeDigits, parsePin } from '../../../shared/validation'
import { ApiError, changeProfilePin } from '../../api/client'
import { useSession } from '../../app/SessionProvider'
import { useOnline } from '../../data/useOnline'
import { useI18n } from '../../i18n'
import { apiErrorKey } from '../../lib/errors'
import { Button } from '../../ui/Button'
import { Field } from '../../ui/Field'
import { Sheet } from '../../ui/Sheet'

export interface ChangePinSheetProps {
  open: boolean
  onClose: () => void
}

export function ChangePinSheet({ open, onClose }: ChangePinSheetProps) {
  const { t } = useI18n()
  const { serverUrl, profileToken, updateProfileToken, invalidateProfileSession } = useSession()
  const [currentPin, setCurrentPin] = useState('')
  const [newPin, setNewPin] = useState('')
  const [confirmPin, setConfirmPin] = useState('')
  const [currentError, setCurrentError] = useState<string | null>(null)
  const [newError, setNewError] = useState<string | null>(null)
  const [confirmError, setConfirmError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const offline = !useOnline()

  if (!open) return null

  function digits(value: string): string {
    return normalizeDigits(value).replace(/\D/g, '').slice(0, 6)
  }

  async function submit() {
    if (submitting || offline || !serverUrl || !profileToken) return
    setCurrentError(null)
    setNewError(null)
    setConfirmError(null)
    setFormError(null)
    const parsedCurrent = parsePin(currentPin)
    if (!parsedCurrent) {
      setCurrentError(t('form.pinInvalid'))
      return
    }
    const parsedNew = parsePin(newPin)
    if (!parsedNew) {
      setNewError(t('form.pinInvalid'))
      return
    }
    if (parsedNew !== parsePin(confirmPin)) {
      setConfirmError(t('settings.pinMismatch'))
      return
    }
    setSubmitting(true)
    try {
      const result = await changeProfilePin(serverUrl, profileToken, {
        currentPin: parsedCurrent,
        newPin: parsedNew,
      })
      updateProfileToken(result.profileToken)
      onClose()
    } catch (error) {
      if (error instanceof ApiError && error.status === 401 && error.code === 'INVALID_PIN') {
        setCurrentError(t('settings.wrongCurrentPin'))
        return
      }
      if (error instanceof ApiError && error.status === 401 && error.code === 'UNAUTHORIZED') {
        invalidateProfileSession()
        return
      }
      setFormError(t(apiErrorKey(error)))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Sheet
      open={open}
      title={t('settings.changePinTitle')}
      onClose={onClose}
      footer={
        <Button block disabled={submitting || offline} onClick={() => void submit()}>
          {t('settings.changePinSubmit')}
        </Button>
      }
    >
      <Field htmlFor="change-pin-current" label={t('settings.currentPin')} error={currentError}>
        {({ describedBy, invalid }) => (
          <input
            id="change-pin-current"
            className={`input glass-field num${invalid ? ' invalid' : ''}`}
            type="password"
            inputMode="numeric"
            autoComplete="current-password"
            value={currentPin}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            onChange={(event) => {
              setCurrentPin(digits(event.target.value))
              if (currentError) setCurrentError(null)
            }}
          />
        )}
      </Field>
      <Field htmlFor="change-pin-new" label={t('settings.newPin')} error={newError}>
        {({ describedBy, invalid }) => (
          <input
            id="change-pin-new"
            className={`input glass-field num${invalid ? ' invalid' : ''}`}
            type="password"
            inputMode="numeric"
            autoComplete="new-password"
            value={newPin}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            onChange={(event) => {
              setNewPin(digits(event.target.value))
              if (newError) setNewError(null)
            }}
          />
        )}
      </Field>
      <Field htmlFor="change-pin-confirm" label={t('settings.confirmPin')} error={confirmError}>
        {({ describedBy, invalid }) => (
          <input
            id="change-pin-confirm"
            className={`input glass-field num${invalid ? ' invalid' : ''}`}
            type="password"
            inputMode="numeric"
            autoComplete="new-password"
            value={confirmPin}
            aria-describedby={describedBy}
            aria-invalid={invalid || undefined}
            onChange={(event) => {
              setConfirmPin(digits(event.target.value))
              if (confirmError) setConfirmError(null)
            }}
          />
        )}
      </Field>
      {formError ? (
        <span className="field-error" role="alert">
          {formError}
        </span>
      ) : null}
    </Sheet>
  )
}
