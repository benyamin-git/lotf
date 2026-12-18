import { useState } from 'react'
import type { ProfileRef, ProfileSummary } from '../../../shared/types'
import { NOTE_MAX, normalizeDigits, parseAmount, sanitizeNote } from '../../../shared/validation'
import { ApiError, createTransaction } from '../../api/client'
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

export interface TransferSheetProps {
  open: boolean
  onClose: () => void
  serverUrl: string
  profileToken: string
  activeProfile: ProfileSummary
  offline: boolean
  onDone: () => void | Promise<void>
}

export function TransferSheet({
  open,
  onClose,
  serverUrl,
  profileToken,
  activeProfile,
  offline,
  onDone,
}: TransferSheetProps) {
  const { t, lang } = useI18n()
  const { invalidateProfileSession } = useSession()
  const { members, errorKey, reload } = useActiveMembers(serverUrl, profileToken)
  const [fromId, setFromId] = useState(activeProfile.id)
  const [selectedToId, setSelectedToId] = useState('')
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const [amountError, setAmountError] = useState<string | null>(null)
  const [noteError, setNoteError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  if (!open) return null

  const memberName = (ref: ProfileRef) => ref.displayName ?? t('member.removed')
  const toOptions = (members ?? []).filter((member) => member.profile.id !== fromId)
  const toId =
    selectedToId && toOptions.some((member) => member.profile.id === selectedToId)
      ? selectedToId
      : (toOptions[0]?.profile.id ?? '')
  const fromMember = members?.find((member) => member.profile.id === fromId)
  const thirdParty = fromId !== activeProfile.id
  const noteLength = Array.from(note).length

  const optionsFor = (list: typeof members) =>
    (list ?? []).map((member) => ({
      value: member.profile.id,
      label:
        member.profile.id === activeProfile.id ? (
          <BidiText k="transfer.youOption" vars={{ name: memberName(member.profile) }} />
        ) : (
          <bdi>{memberName(member.profile)}</bdi>
        ),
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
    if (!fromId || !toId || fromId === toId) {
      setFormError(t('transfer.sameProfile'))
      return
    }
    setSubmitting(true)
    try {
      await createTransaction(serverUrl, profileToken, {
        fromProfileId: fromId,
        toProfileId: toId,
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
      title={t('transfer.title')}
      onClose={onClose}
      footer={
        <Button
          block
          disabled={offline || submitting || !members || !fromId || !toId}
          onClick={() => void submit()}
        >
          {thirdParty ? t('transfer.propose') : t('transfer.submit')}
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
            id="transfer-from"
            label={t('transfer.from')}
            value={fromId}
            options={optionsFor(members)}
            onChange={(next) => {
              setFromId(next)
              setFormError(null)
            }}
            disabled={offline || submitting}
          />
          <SelectField
            id="transfer-to"
            label={t('transfer.to')}
            value={toId}
            options={optionsFor(toOptions)}
            onChange={(next) => {
              setSelectedToId(next)
              setFormError(null)
            }}
            disabled={offline || submitting || toOptions.length === 0}
          />
          <Field
            htmlFor="transfer-amount"
            label={t('transfer.amount')}
            helper={t('transfer.amountHelper')}
            error={amountError}
          >
            {({ describedBy, invalid }) => (
              <div className="input-wrap">
                <input
                  id="transfer-amount"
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
            htmlFor="transfer-note"
            label={t('transfer.note')}
            counter={t('field.counter', {
              count: toLocaleDigits(noteLength, lang),
              max: toLocaleDigits(NOTE_MAX, lang),
            })}
            error={noteError}
          >
            {({ describedBy, invalid }) => (
              <input
                id="transfer-note"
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
          {thirdParty && fromMember ? (
            <Notice>
              <BidiText
                k="transfer.thirdPartyNotice"
                vars={{ name: memberName(fromMember.profile) }}
              />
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
