import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import {
  formatCardNumber,
  normalizeCardNumber,
  normalizeDigits,
  normalizeDisplayName,
} from '../../../shared/validation'
import { ApiError, fetchHome, updateMe, uploadAvatar } from '../../api/client'
import { useSession } from '../../app/SessionProvider'
import { useOnline } from '../../data/useOnline'
import { useI18n } from '../../i18n'
import type { TranslationKey } from '../../i18n'
import { apiErrorKey } from '../../lib/errors'
import { AVATAR_INPUT_MAX_BYTES, AVATAR_INPUT_TYPES, downscaleImage } from '../../lib/image'
import { invalidateAvatarCache } from '../../ui/avatarCache'
import { Button } from '../../ui/Button'
import { Field } from '../../ui/Field'
import { ProfileAvatar } from '../../ui/ProfileAvatar'
import { Sheet } from '../../ui/Sheet'

export interface EditProfileSheetProps {
  open: boolean
  onClose: () => void
}

export function EditProfileSheet({ open, onClose }: EditProfileSheetProps) {
  const { t } = useI18n()
  const { serverUrl, profileToken, activeProfile, updateActiveProfile, invalidateProfileSession } =
    useSession()
  const offline = !useOnline()
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [displayName, setDisplayName] = useState(activeProfile?.displayName ?? '')
  const [cardDigits, setCardDigits] = useState(activeProfile?.cardNumber ?? '')
  const [photoBlob, setPhotoBlob] = useState<Blob | null>(null)
  const [photoPreview, setPhotoPreview] = useState<string | null>(null)
  const [photoError, setPhotoError] = useState<string | null>(null)
  const [nameError, setNameError] = useState<string | null>(null)
  const [cardError, setCardError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [processing, setProcessing] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [loadingProfile, setLoadingProfile] = useState(true)
  const [loadErrorKey, setLoadErrorKey] = useState<TranslationKey | null>(null)
  const [reloadNonce, setReloadNonce] = useState(0)

  useEffect(() => {
    return () => {
      if (photoPreview && typeof URL.revokeObjectURL === 'function') {
        URL.revokeObjectURL(photoPreview)
      }
    }
  }, [photoPreview])

  useEffect(() => {
    if (!open || !serverUrl || !profileToken) return
    let cancelled = false
    void (async () => {
      setLoadingProfile(true)
      setLoadErrorKey(null)
      try {
        const home = await fetchHome(serverUrl, profileToken)
        if (cancelled) return
        updateActiveProfile(home.profile)
        setDisplayName(home.profile.displayName)
        setCardDigits(home.profile.cardNumber ?? '')
        setLoadingProfile(false)
      } catch (error) {
        if (cancelled) return
        if (error instanceof ApiError && error.status === 401 && error.code === 'UNAUTHORIZED') {
          invalidateProfileSession()
          return
        }
        setLoadErrorKey(apiErrorKey(error))
        setLoadingProfile(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [invalidateProfileSession, open, profileToken, reloadNonce, serverUrl, updateActiveProfile])

  if (!open || !serverUrl || !profileToken) return null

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

  async function save() {
    if (processing || submitting || offline || loadingProfile || loadErrorKey) return
    if (!serverUrl || !profileToken) return
    setPhotoError(null)
    setNameError(null)
    setCardError(null)
    setFormError(null)
    let normalizedName: string
    try {
      normalizedName = normalizeDisplayName(displayName)
    } catch {
      setNameError(t(displayName.trim().length === 0 ? 'form.nameRequired' : 'form.nameInvalid'))
      return
    }
    if (cardDigits.length > 0 && !normalizeCardNumber(cardDigits)) {
      setCardError(t('form.cardInvalid'))
      return
    }
    setSubmitting(true)
    try {
      const updated = await updateMe(serverUrl, profileToken, {
        displayName: normalizedName,
        cardNumber: cardDigits.length === 16 ? cardDigits : null,
      })
      let profile = updated.profile
      updateActiveProfile(profile)
      if (photoBlob) {
        try {
          await uploadAvatar(serverUrl, profileToken, photoBlob)
          profile = { ...profile, hasAvatar: true }
        } catch (uploadError) {
          if (
            uploadError instanceof ApiError &&
            uploadError.status === 401 &&
            uploadError.code === 'UNAUTHORIZED'
          ) {
            invalidateProfileSession()
            return
          }
          invalidateAvatarCache(profile.id)
          setFormError(t(apiErrorKey(uploadError, 'errors.uploadFailed')))
          return
        }
      }
      invalidateAvatarCache(profile.id)
      updateActiveProfile(profile)
      onClose()
    } catch (error) {
      if (error instanceof ApiError && error.status === 401 && error.code === 'UNAUTHORIZED') {
        invalidateProfileSession()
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
    <Sheet
      open={open}
      title={t('settings.editTitle')}
      onClose={onClose}
      footer={
        loadingProfile || loadErrorKey ? undefined : (
          <Button block disabled={processing || submitting || offline} onClick={() => void save()}>
            {submitting ? t('action.saving') : t('action.save')}
          </Button>
        )
      }
    >
      {loadingProfile ? (
        <span className="t-micro muted">{t('loading')}</span>
      ) : loadErrorKey ? (
        <>
          <span className="field-error" role="alert">
            {t(loadErrorKey)}
          </span>
          <Button variant="tonal" onClick={() => setReloadNonce((value) => value + 1)}>
            {t('action.retry')}
          </Button>
        </>
      ) : (
        <>
          <div className="field">
            <div className="photo-row">
              {photoPreview ? (
                <img
                  className="avatar lg photo-preview"
                  src={photoPreview}
                  alt={t('settings.avatarAlt', {
                    name: activeProfile?.displayName ?? '',
                  })}
                />
              ) : activeProfile ? (
                <ProfileAvatar
                  profileId={activeProfile.id}
                  hasAvatar={activeProfile.hasAvatar}
                  displayName={activeProfile.displayName}
                  token={profileToken}
                  serverUrl={serverUrl}
                  size="lg"
                />
              ) : (
                <span className="avatar lg glass-tile" aria-hidden="true">
                  •
                </span>
              )}
              <div className="txt">
                <input
                  ref={fileInputRef}
                  id="edit-profile-photo"
                  className="visually-hidden"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  aria-label={t('settings.photoChoose')}
                  onChange={(event) => void handleFile(event)}
                />
                <Button
                  variant="tonal"
                  disabled={processing || submitting || offline}
                  onClick={() => fileInputRef.current?.click()}
                >
                  {photoPreview || activeProfile?.hasAvatar
                    ? t('settings.photoChange')
                    : t('settings.photoChoose')}
                </Button>
              </div>
            </div>
            <span className="helper">{t('settings.photoHelper')}</span>
            {photoError ? (
              <span className="field-error" role="alert">
                {photoError}
              </span>
            ) : null}
          </div>
          <Field
            htmlFor="edit-profile-name"
            label={t('settings.displayName')}
            helper={t('settings.nameHelper')}
            error={nameError}
          >
            {({ describedBy, invalid }) => (
              <input
                id="edit-profile-name"
                className={`input glass-field${invalid ? ' invalid' : ''}`}
                type="text"
                autoComplete="off"
                value={displayName}
                aria-describedby={describedBy}
                aria-invalid={invalid || undefined}
                onChange={(event) => {
                  setDisplayName(event.target.value)
                  if (nameError) setNameError(null)
                }}
              />
            )}
          </Field>
          <Field
            htmlFor="edit-profile-card"
            label={t('settings.cardLabel')}
            helper={t('settings.cardHelper')}
            error={cardError}
          >
            {({ describedBy, invalid }) => (
              <input
                id="edit-profile-card"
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
        </>
      )}
    </Sheet>
  )
}
