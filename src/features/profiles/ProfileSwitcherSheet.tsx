import { useCallback, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { ChevronRight, Plus } from 'lucide-react'
import type { ProfilePickerItem } from '../../../shared/types'
import { normalizeDigits, normalizeDisplayName, parsePin } from '../../../shared/validation'
import { ApiError, createProfile, listProfiles, unlockProfile } from '../../api/client'
import { useSession } from '../../app/SessionProvider'
import { useI18n } from '../../i18n'
import type { TranslationKey } from '../../i18n'
import { apiErrorKey } from '../../lib/errors'
import { Button } from '../../ui/Button'
import { Field } from '../../ui/Field'
import { PinPad } from '../../ui/PinPad'
import { ProfileAvatar } from '../../ui/ProfileAvatar'
import { Sheet } from '../../ui/Sheet'

type Mode = 'list' | 'pin' | 'new'

export interface ProfileSwitcherSheetProps {
  open: boolean
  onClose: () => void
  initialMode?: Mode
}

export function ProfileSwitcherSheet({
  open,
  onClose,
  initialMode = 'list',
}: ProfileSwitcherSheetProps) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const { serverUrl, deviceToken, activeProfileId, setActiveProfile, changeServer } = useSession()
  const [mode, setMode] = useState<Mode>(initialMode)
  const [profiles, setProfiles] = useState<ProfilePickerItem[] | null>(null)
  const [listErrorKey, setListErrorKey] = useState<TranslationKey | null>(null)
  const [selected, setSelected] = useState<ProfilePickerItem | null>(null)
  const [pin, setPin] = useState('')
  const [pinErrorKey, setPinErrorKey] = useState<TranslationKey | null>(null)
  const [newName, setNewName] = useState('')
  const [newPin, setNewPin] = useState('')
  const [nameError, setNameError] = useState<string | null>(null)
  const [pinFieldError, setPinFieldError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const loadProfiles = useCallback(async () => {
    if (!serverUrl || !deviceToken) return
    setListErrorKey(null)
    setProfiles(null)
    try {
      const result = await listProfiles(serverUrl, deviceToken)
      setProfiles(result.profiles)
    } catch (error) {
      if (error instanceof ApiError && error.status === 401 && error.code === 'UNAUTHORIZED') {
        changeServer()
        onClose()
        return
      }
      setListErrorKey(apiErrorKey(error))
    }
  }, [changeServer, deviceToken, onClose, serverUrl])

  useEffect(() => {
    if (!open) return
    void (async () => {
      await loadProfiles()
    })()
  }, [open, loadProfiles])

  function backToList() {
    setMode('list')
    setSelected(null)
    setPin('')
    setPinErrorKey(null)
    setNameError(null)
    setPinFieldError(null)
    setFormError(null)
  }

  async function submitPin() {
    if (!selected || !serverUrl || !deviceToken || submitting) return
    if (pin.length < 4 || pin.length > 6) return
    setSubmitting(true)
    setPinErrorKey(null)
    try {
      const result = await unlockProfile(serverUrl, deviceToken, selected.id, pin)
      setActiveProfile(result.profileToken, result.profile.id, result.profile)
      onClose()
      navigate('/home', { replace: true })
    } catch (error) {
      if (error instanceof ApiError && error.status === 401 && error.code === 'UNAUTHORIZED') {
        changeServer()
        return
      }
      setPinErrorKey(apiErrorKey(error, 'pin.wrong'))
    } finally {
      setSubmitting(false)
    }
  }

  async function submitNew() {
    if (!serverUrl || !deviceToken || submitting) return
    setNameError(null)
    setPinFieldError(null)
    setFormError(null)
    let normalizedName: string
    try {
      normalizedName = normalizeDisplayName(newName)
    } catch {
      setNameError(t(newName.trim().length === 0 ? 'form.nameRequired' : 'form.nameInvalid'))
      return
    }
    const parsedPin = parsePin(newPin)
    if (!parsedPin) {
      setPinFieldError(t('form.pinInvalid'))
      return
    }
    setSubmitting(true)
    try {
      const result = await createProfile(serverUrl, deviceToken, {
        displayName: normalizedName,
        pin: parsedPin,
      })
      setActiveProfile(result.profileToken, result.profile.id, result.profile)
      onClose()
      navigate('/home', { replace: true })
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

  const title =
    mode === 'list'
      ? t('settings.switcherTitle')
      : mode === 'pin'
        ? t('pin.title')
        : t('newProfile.title')

  let footer: ReactNode = undefined
  if (mode === 'pin' && selected) {
    footer = (
      <div className="btn-row">
        <Button variant="tonal" onClick={backToList}>
          {t('nav.back')}
        </Button>
        <Button
          disabled={submitting || pin.length < 4 || pin.length > 6}
          onClick={() => void submitPin()}
        >
          {t('wizard.continue')}
        </Button>
      </div>
    )
  } else if (mode === 'new') {
    footer = (
      <div className="btn-row">
        <Button variant="tonal" onClick={backToList}>
          {t('nav.back')}
        </Button>
        <Button disabled={submitting} onClick={() => void submitNew()}>
          {t('wizard.continue')}
        </Button>
      </div>
    )
  }

  return (
    <Sheet open={open} title={title} onClose={onClose} footer={footer}>
      {mode === 'list' ? (
        listErrorKey ? (
          <>
            <span className="field-error" role="alert">
              {t(listErrorKey)}
            </span>
            <Button variant="tonal" onClick={() => void loadProfiles()}>
              {t('action.retry')}
            </Button>
          </>
        ) : profiles === null ? (
          <span className="t-micro muted">{t('loading')}</span>
        ) : (
          <>
            <div className="group glass-sub">
              {profiles.map((profile) => {
                const isCurrent = profile.id === activeProfileId
                return (
                  <button
                    key={profile.id}
                    type="button"
                    className="row row-btn"
                    onClick={() => {
                      if (isCurrent) {
                        onClose()
                        return
                      }
                      setSelected(profile)
                      setPin('')
                      setPinErrorKey(null)
                      setMode('pin')
                    }}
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
                      <span className="row-title">
                        <bdi>{profile.displayName}</bdi>
                      </span>
                    </span>
                    <span className="row-trail">
                      {isCurrent ? (
                        <span className="chip glass-tint">{t('settings.switcherCurrent')}</span>
                      ) : (
                        <ChevronRight className="icon flip-rtl" aria-hidden="true" />
                      )}
                    </span>
                  </button>
                )
              })}
            </div>
            <Button
              variant="tonal"
              block
              onClick={() => {
                setNewName('')
                setNewPin('')
                setNameError(null)
                setPinFieldError(null)
                setFormError(null)
                setMode('new')
              }}
            >
              <Plus className="icon" aria-hidden="true" />
              {t('settings.switcherNew')}
            </Button>
          </>
        )
      ) : null}

      {mode === 'pin' && selected ? (
        <>
          <div className="who-row">
            <ProfileAvatar
              profileId={selected.id}
              hasAvatar={selected.hasAvatar}
              displayName={selected.displayName}
              token={deviceToken ?? ''}
              serverUrl={serverUrl ?? ''}
            />
            <div className="txt">
              <span className="t-title">
                <bdi>{selected.displayName}</bdi>
              </span>
              <span className="t-micro muted">{t('pin.profilePin')}</span>
            </div>
          </div>
          <PinPad
            value={pin}
            onChange={(next) => {
              setPin(next)
              if (pinErrorKey) setPinErrorKey(null)
            }}
            maxLength={6}
            error={pinErrorKey ? t(pinErrorKey) : null}
            disabled={submitting}
          />
        </>
      ) : null}

      {mode === 'new' ? (
        <>
          <Field
            htmlFor="switcher-new-name"
            label={t('newProfile.nameLabel')}
            helper={t('newProfile.nameHelper')}
            error={nameError}
          >
            {({ describedBy, invalid }) => (
              <input
                id="switcher-new-name"
                className={`input glass-field${invalid ? ' invalid' : ''}`}
                type="text"
                autoComplete="off"
                value={newName}
                aria-describedby={describedBy}
                aria-invalid={invalid || undefined}
                onChange={(event) => {
                  setNewName(event.target.value)
                  if (nameError) setNameError(null)
                }}
              />
            )}
          </Field>
          <Field
            htmlFor="switcher-new-pin"
            label={t('newProfile.pinLabel')}
            helper={t('newProfile.pinHelper')}
            error={pinFieldError}
          >
            {({ describedBy, invalid }) => (
              <input
                id="switcher-new-pin"
                className={`input glass-field num${invalid ? ' invalid' : ''}`}
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                value={newPin}
                aria-describedby={describedBy}
                aria-invalid={invalid || undefined}
                onChange={(event) => {
                  setNewPin(normalizeDigits(event.target.value).replace(/\D/g, '').slice(0, 6))
                  if (pinFieldError) setPinFieldError(null)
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
      ) : null}
    </Sheet>
  )
}
