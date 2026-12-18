import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { useNavigate } from 'react-router'
import { ApiError, updateMe, uploadAvatar } from '../../api/client'
import { useSession } from '../../app/SessionProvider'
import { useI18n } from '../../i18n'
import { apiErrorKey } from '../../lib/errors'
import { AVATAR_INPUT_MAX_BYTES, AVATAR_INPUT_TYPES, downscaleImage } from '../../lib/image'
import { formatCardNumber, normalizeCardNumber, normalizeDigits } from '../../../shared/validation'
import { invalidateAvatarCache } from '../../ui/avatarCache'
import { Button } from '../../ui/Button'
import { Field } from '../../ui/Field'

export function PhotoCardStep() {
  const { t } = useI18n()
  const {
    serverUrl,
    profileToken,
    activeProfile,
    updateActiveProfile,
    completeOnboarding,
    invalidateProfileSession,
    changeServer,
  } = useSession()
  const navigate = useNavigate()
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [cardDigits, setCardDigits] = useState('')
  const [cardError, setCardError] = useState<string | null>(null)
  const [photoBlob, setPhotoBlob] = useState<Blob | null>(null)
  const [photoPreview, setPhotoPreview] = useState<string | null>(null)
  const [photoError, setPhotoError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [processing, setProcessing] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    return () => {
      if (photoPreview && typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(photoPreview)
      }
    }
  }, [photoPreview])

  const displayName = activeProfile?.displayName ?? ''
  const initial = displayName ? (Array.from(displayName.trim())[0] ?? '•') : '•'

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setPhotoError(null)
    if (!(AVATAR_INPUT_TYPES as readonly string[]).includes(file.type)) {
      setPhotoError(t('form.photoType'))
      return
    }
    if (file.size > AVATAR_INPUT_MAX_BYTES) {
      setPhotoError(t('form.photoTooLarge'))
      return
    }
    setProcessing(true)
    try {
      const blob = await downscaleImage(file)
      setPhotoBlob(blob)
      setPhotoPreview(URL.createObjectURL(blob))
    } catch {
      setPhotoError(t('errors.generic'))
    } finally {
      setProcessing(false)
    }
  }

  function finishWithoutExtras() {
    if (submitting) return
    completeOnboarding()
    navigate('/home', { replace: true })
  }

  async function finish() {
    if (submitting || processing) return
    setCardError(null)
    setPhotoError(null)
    setFormError(null)
    if (cardDigits.length > 0 && !normalizeCardNumber(cardDigits)) {
      setCardError(t('form.cardInvalid'))
      return
    }
    if (!serverUrl || !profileToken || !activeProfile) return
    setSubmitting(true)
    try {
      let profile = activeProfile
      if (cardDigits.length === 16) {
        const updated = await updateMe(serverUrl, profileToken, { cardNumber: cardDigits })
        profile = updated.profile
        updateActiveProfile(profile)
      }
      if (photoBlob) {
        await uploadAvatar(serverUrl, profileToken, photoBlob)
        profile = { ...profile, hasAvatar: true }
        invalidateAvatarCache(profile.id)
        updateActiveProfile(profile)
      }
      completeOnboarding()
      navigate('/home', { replace: true })
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        if (error.code === 'UNAUTHORIZED') {
          invalidateProfileSession()
          return
        }
        changeServer()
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
          <h1 className="t-display">{t('photoCard.title')}</h1>
          <p className="t-prose muted">{t('photoCard.subtitle')}</p>
        </div>
        <div className="field">
          <div className="photo-row">
            {photoPreview ? (
              <img
                className="avatar lg photo-preview"
                src={photoPreview}
                alt={t('settings.avatarAlt', { name: displayName || t('member.removed') })}
              />
            ) : (
              <span className="avatar lg glass-tile" aria-hidden="true">
                {initial}
              </span>
            )}
            <div className="txt">
              <input
                ref={fileInputRef}
                id="wizard-photo"
                className="visually-hidden"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                aria-label={t('photoCard.choosePhoto')}
                onChange={(event) => void handleFile(event)}
              />
              <Button
                variant="tonal"
                disabled={processing || submitting}
                onClick={() => fileInputRef.current?.click()}
              >
                {photoPreview ? t('photoCard.changePhoto') : t('photoCard.choosePhoto')}
              </Button>
            </div>
          </div>
          <span className="helper">{t('photoCard.photoHelper')}</span>
          {photoError ? (
            <span className="field-error" role="alert">
              {photoError}
            </span>
          ) : null}
        </div>
        <Field
          htmlFor="wizard-card"
          label={t('photoCard.cardLabel')}
          helper={t('photoCard.cardHelper')}
          error={cardError}
        >
          {({ describedBy, invalid }) => (
            <input
              id="wizard-card"
              className={`input glass-field num${invalid ? ' invalid' : ''}`}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={formatCardNumber(cardDigits)}
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              onChange={(event) => {
                setCardDigits(normalizeDigits(event.target.value).replace(/\D/g, '').slice(0, 16))
                if (cardError) setCardError(null)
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
        <Button block disabled={submitting || processing} onClick={() => void finish()}>
          {t('photoCard.finish')}
        </Button>
        <Button variant="text" block disabled={submitting} onClick={finishWithoutExtras}>
          {t('photoCard.skip')}
        </Button>
      </div>
    </>
  )
}
