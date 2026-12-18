import { useState } from 'react'
import type { ProfileSummary } from '../../../shared/types'
import { NOTE_MAX, normalizeDigits, parseAmount, sanitizeNote } from '../../../shared/validation'
import { ApiError, createRequest } from '../../api/client'
import { useSession } from '../../app/SessionProvider'
import { useI18n } from '../../i18n'
import { apiErrorKey } from '../../lib/errors'
import { toLocaleDigits } from '../../lib/format'
import { BidiText } from '../../ui/BidiText'
import { Button } from '../../ui/Button'
import { Field } from '../../ui/Field'
import { Notice } from '../../ui/Notice'
import { ProfileAvatar } from '../../ui/ProfileAvatar'
import { SelectField } from '../../ui/SelectField'
import { Sheet } from '../../ui/Sheet'
import { useActiveMembers } from './useActiveMembers'

export interface RequestSheetProps {
  open: boolean
  onClose: () => void
  serverUrl: string
  profileToken: string
  activeProfile: ProfileSummary
  offline: boolean
  onDone: () => void | Promise<void>
}

export function RequestSheet({
  open,
  onClose,
  serverUrl,
  profileToken,
  activeProfile,
  offline,
  onDone,
}: RequestSheetProps) {
  const { t, lang } = useI18n()
  const { invalidateProfileSession } = useSession()
  const { members, errorKey, reload } = useActiveMembers(serverUrl, profileToken)
  const [selectedFromId, setSelectedFromId] = useState('')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [amountError, setAmountError] = useState<string | null>(null)
  const [noteError, setNoteError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  if (!open) return null

  const targets = (members ?? []).filter((member) => member.profile.id !== activeProfile.id)
  const fromId =
    selectedFromId && targets.some((member) => member.profile.id === selectedFromId)
      ? selectedFromId
      : (targets[0]?.profile.id ?? '')
  const targetMember = members?.find((member) => member.profile.id === fromId)
  const targetName = targetMember ? (targetMember.profile.displayName ?? t('member.removed')) : ''
  const noteLength = Array.from(note).length

  const targetOptions = targets.map((member) => ({
    value: member.profile.id,
    label: <bdi>{member.profile.displayName ?? t('member.removed')}</bdi>,
    leading: (
      <ProfileAvatar
        profileId={member.profile.id}
        hasAvatar={member.profile.hasAvatar}
        displayName={member.profile.displayName}
        token={profileToken}
        serverUrl={serverUrl}
        size="sm"
      />
    ),
  }))

  async function submit() {
    if (submitting || offline || !members) return
    setAmountError(null)
    setNoteError(null)
    setFormError(null)
    const parsedAmount = parseAmount(amount)
    if (parsedAmount === null) {
      setAmountError(t('form.amountInvalid'))
      return
    }
    let trimmedNote: string
    try {
      trimmedNote = sanitizeNote(note)
    } catch {
      setNoteError(t('form.noteTooLong'))
      return
    }
    if (!fromId || fromId === activeProfile.id) {
      setFormError(t('request.sameProfile'))
      return
    }
    setSubmitting(true)
    try {
      await createRequest(serverUrl, profileToken, {
        fromProfileId: fromId,
        amount: parsedAmount,
        note: trimmedNote,
      })
      await onDone()
    } catch (error) {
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
      title={t('request.title')}
      onClose={onClose}
      footer={
        <Button
          block
          disabled={offline || submitting || !members || !fromId}
          onClick={() => void submit()}
        >
          {t('request.submit')}
        </Button>
      }
    >
      {errorKey ? (
        <>
          <span className="field-error" role="alert">
            {t(errorKey)}
          </span>
          <Button variant="tonal" onClick={reload}>
            {t('action.retry')}
          </Button>
        </>
      ) : members === null ? (
        <span className="t-micro muted">{t('loading')}</span>
      ) : (
        <>
          <SelectField
            id="request-from"
            label={t('request.from')}
            value={fromId}
            options={targetOptions}
            onChange={(next) => {
              setSelectedFromId(next)
              setFormError(null)
            }}
            disabled={offline || submitting || targetOptions.length === 0}
          />
          <Field label={t('request.to')}>
            <div className="readout glass-field">
              <ProfileAvatar
                profileId={activeProfile.id}
                hasAvatar={activeProfile.hasAvatar}
                displayName={activeProfile.displayName}
                token={profileToken}
                serverUrl={serverUrl}
                size="sm"
              />
              <span>
                <BidiText k="request.you" vars={{ name: activeProfile.displayName }} />
              </span>
            </div>
          </Field>
          <Field
            htmlFor="request-amount"
            label={t('transfer.amount')}
            helper={t('transfer.amountHelper')}
            error={amountError}
          >
            {({ describedBy, invalid }) => (
              <div className="input-wrap">
                <input
                  id="request-amount"
                  className={`input glass-field num${invalid ? ' invalid' : ''}`}
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={amount}
                  aria-describedby={describedBy}
                  aria-invalid={invalid || undefined}
                  onChange={(event) => {
                    setAmount(normalizeDigits(event.target.value))
                    if (amountError) setAmountError(null)
                  }}
                />
                <span className="input-suffix" aria-hidden="true">
                  T
                </span>
              </div>
            )}
          </Field>
          <Field
            htmlFor="request-note"
            label={t('transfer.note')}
            counter={t('field.counter', {
              count: toLocaleDigits(noteLength, lang),
              max: toLocaleDigits(NOTE_MAX, lang),
            })}
            error={noteError}
          >
            {({ describedBy, invalid }) => (
              <input
                id="request-note"
                className={`input glass-field${invalid ? ' invalid' : ''}`}
                type="text"
                autoComplete="off"
                value={note}
                aria-describedby={describedBy}
                aria-invalid={invalid || undefined}
                onChange={(event) => {
                  setNote(event.target.value)
                  if (noteError) setNoteError(null)
                }}
              />
            )}
          </Field>
          {targetName ? (
            <Notice>
              <BidiText k="request.helper" vars={{ name: targetName }} />
            </Notice>
          ) : null}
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
