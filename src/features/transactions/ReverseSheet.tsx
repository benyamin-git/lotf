import { useState } from 'react'
import { reversalDraft } from '../../../shared/ledger'
import type { ProfileRef, TransactionDTO } from '../../../shared/types'
import { NOTE_MAX, sanitizeNote } from '../../../shared/validation'
import { ApiError, createTransaction } from '../../api/client'
import { useSession } from '../../app/SessionProvider'
import { useI18n } from '../../i18n'
import { apiErrorKey } from '../../lib/errors'
import { toLocaleDigits } from '../../lib/format'
import { BidiText } from '../../ui/BidiText'
import { Button } from '../../ui/Button'
import { Field } from '../../ui/Field'
import { Notice } from '../../ui/Notice'
import { Sheet } from '../../ui/Sheet'

export interface ReverseSheetProps {
  open: boolean
  onClose: () => void
  transaction: TransactionDTO | null
  serverUrl: string
  profileToken: string
  activeProfileId: string
  offline: boolean
  onDone: () => void | Promise<void>
}

export function ReverseSheet({
  open,
  onClose,
  transaction,
  serverUrl,
  profileToken,
  activeProfileId,
  offline,
  onDone,
}: ReverseSheetProps) {
  const { t, lang, formatT, formatDateTime } = useI18n()
  const { invalidateProfileSession } = useSession()
  const [note, setNote] = useState('')
  const [noteError, setNoteError] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  if (!open || !transaction) return null

  const draft = reversalDraft(transaction)
  const name = (ref: ProfileRef) => ref.displayName ?? t('member.removed')
  const originalFrom = name(transaction.from)
  const originalTo = name(transaction.to)
  const thirdParty = draft.fromProfileId !== activeProfileId
  const noteLength = Array.from(note).length

  async function submit() {
    if (submitting || offline || !transaction) return
    setNoteError(null)
    setFormError(null)
    let trimmedNote: string
    try {
      trimmedNote = sanitizeNote(note)
    } catch {
      setNoteError(t('form.noteTooLong'))
      return
    }
    setSubmitting(true)
    try {
      await createTransaction(serverUrl, profileToken, {
        fromProfileId: draft.fromProfileId,
        toProfileId: draft.toProfileId,
        amount: draft.amount,
        note: trimmedNote,
        reversesTransactionId: transaction.id,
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
      title={t('reverse.title')}
      onClose={onClose}
      footer={
        <div className="btn-row">
          <Button variant="tonal" onClick={onClose}>
            {t('action.dismiss')}
          </Button>
          <Button disabled={offline || submitting} onClick={() => void submit()}>
            {t('reverse.submit')}
          </Button>
        </div>
      }
    >
      <div className="glass-sub sheet-summary">
        <span className="t-label muted">{t('reverse.reversalEntry')}</span>
        <span className="summary-route">
          <BidiText k="feed.route" vars={{ from: originalTo, to: originalFrom }} />
        </span>
        <span className="t-numeric num summary-amount">
          <bdi dir="ltr">{formatT(transaction.amount)}</bdi>
        </span>
      </div>
      <div className="glass-sub sheet-summary">
        <span className="t-label muted">{t('reverse.originalEntry')}</span>
        <span className="summary-route">
          <BidiText k="feed.route" vars={{ from: originalFrom, to: originalTo }} />
        </span>
        <div className="summary-meta">
          <span className="t-body num">
            <bdi dir="ltr">{formatT(transaction.amount)}</bdi>
          </span>
          <span className="t-micro muted">{formatDateTime(transaction.createdAt)}</span>
        </div>
        {transaction.note ? (
          <p className="summary-note">
            <bdi>{transaction.note}</bdi>
          </p>
        ) : null}
      </div>
      <Field
        htmlFor="reverse-note"
        label={t('reverse.noteLabel')}
        counter={t('field.counter', {
          count: toLocaleDigits(noteLength, lang),
          max: toLocaleDigits(NOTE_MAX, lang),
        })}
        helper={t('reverse.noteHelper')}
        error={noteError}
      >
        {({ describedBy, invalid }) => (
          <input
            id="reverse-note"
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
      {thirdParty ? <Notice>{t('reverse.notice')}</Notice> : null}
      {formError ? (
        <span className="field-error" role="alert">
          {formError}
        </span>
      ) : null}
    </Sheet>
  )
}
