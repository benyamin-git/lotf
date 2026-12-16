import { useState } from 'react'
import type { ReactNode } from 'react'
import type { PendingItem } from '../../../shared/types'
import {
  acceptRequest,
  cancelRequest,
  cancelTransaction,
  confirmTransaction,
  declineRequest,
  declineTransaction,
} from '../../api/client'
import { ApiError } from '../../api/client'
import { useSession } from '../../app/SessionProvider'
import { useI18n } from '../../i18n'
import type { TranslationKey } from '../../i18n'
import { apiErrorKey } from '../../lib/errors'
import { Button } from '../../ui/Button'

export interface PendingCardProps {
  item: PendingItem
  serverUrl: string
  profileToken: string
  offline: boolean
  onChanged: () => void | Promise<void>
}

type Action = 'accept' | 'decline' | 'confirm' | 'cancel'

export function PendingCard({
  item,
  serverUrl,
  profileToken,
  offline,
  onChanged,
}: PendingCardProps) {
  const { t, formatT } = useI18n()
  const { invalidateProfileSession } = useSession()
  const [busy, setBusy] = useState(false)
  const [errorKey, setErrorKey] = useState<TranslationKey | null>(null)

  const refName = (ref: { displayName: string | null }) => ref.displayName ?? t('member.removed')

  async function run(action: Action) {
    if (busy || offline) return
    setBusy(true)
    setErrorKey(null)
    try {
      if (item.kind === 'request_received') {
        if (action === 'accept') await acceptRequest(serverUrl, profileToken, item.id)
        else await declineRequest(serverUrl, profileToken, item.id)
      } else if (item.kind === 'request_sent') {
        await cancelRequest(serverUrl, profileToken, item.id)
      } else if (item.kind === 'transfer_confirm') {
        if (action === 'confirm') await confirmTransaction(serverUrl, profileToken, item.id)
        else await declineTransaction(serverUrl, profileToken, item.id)
      } else {
        await cancelTransaction(serverUrl, profileToken, item.id)
      }
      await onChanged()
    } catch (error) {
      if (error instanceof ApiError && error.status === 401 && error.code === 'UNAUTHORIZED') {
        invalidateProfileSession()
        return
      }
      setErrorKey(apiErrorKey(error))
    } finally {
      setBusy(false)
    }
  }

  const disabled = offline || busy
  const notePart = item.note ? `“${item.note}”` : null

  let content: ReactNode
  if (item.kind === 'request_received') {
    const name = refName(item.profile)
    content = (
      <article className="glass-sub pending-card">
        <div>
          <div className="pending-title">
            {t('pending.requestReceived', { name, amount: formatT(item.amount) })}
          </div>
          <div className="pending-sub">
            {[notePart, t('pending.waitingForAnswer')].filter(Boolean).join(' · ')}
          </div>
        </div>
        <div className="pending-actions">
          <Button variant="tonal" disabled={disabled} onClick={() => void run('accept')}>
            {t('action.accept')}
          </Button>
          <Button variant="text-loss" disabled={disabled} onClick={() => void run('decline')}>
            {t('action.decline')}
          </Button>
        </div>
        {errorKey ? (
          <span className="field-error" role="alert">
            {t(errorKey)}
          </span>
        ) : null}
      </article>
    )
  } else if (item.kind === 'request_sent') {
    const name = refName(item.profile)
    content = (
      <article className="glass-sub pending-card pending-out">
        <div>
          <div className="pending-title">
            {t('pending.requestSent', { name, amount: formatT(item.amount) })}
          </div>
          <div className="pending-sub">
            {[notePart, t('pending.waitingFor', { name })].filter(Boolean).join(' · ')}
          </div>
        </div>
        <Button variant="text" disabled={disabled} onClick={() => void run('cancel')}>
          {t('action.cancel')}
        </Button>
        {errorKey ? (
          <span className="field-error" role="alert">
            {t(errorKey)}
          </span>
        ) : null}
      </article>
    )
  } else if (item.kind === 'transfer_confirm') {
    const toName = refName(item.to)
    const subParts = [t('pending.selfRoute', { name: toName }), formatT(item.amount)]
    if (item.note) subParts.push(`“${item.note}”`)
    if (item.reversesTransactionId) subParts.push(t('pending.reversal'))
    content = (
      <article className="glass-sub pending-card">
        <div>
          <div className="pending-title">
            {t('pending.transferConfirm', { name: refName(item.recordedBy) })}
          </div>
          <div className="pending-sub">{subParts.join(' · ')}</div>
        </div>
        <div className="pending-actions">
          <Button variant="tonal" disabled={disabled} onClick={() => void run('confirm')}>
            {t('action.confirm')}
          </Button>
          <Button variant="text-loss" disabled={disabled} onClick={() => void run('decline')}>
            {t('action.decline')}
          </Button>
        </div>
        {errorKey ? (
          <span className="field-error" role="alert">
            {t(errorKey)}
          </span>
        ) : null}
      </article>
    )
  } else {
    const fromName = refName(item.from)
    const toName = refName(item.to)
    const subParts = [t('feed.route', { from: fromName, to: toName }), formatT(item.amount)]
    if (item.note) subParts.push(`“${item.note}”`)
    if (item.reversesTransactionId) subParts.push(t('pending.reversal'))
    content = (
      <article className="glass-sub pending-card pending-out">
        <div>
          <div className="pending-title">
            {t('pending.transferSent', { from: fromName, to: toName })}
          </div>
          <div className="pending-sub">{subParts.join(' · ')}</div>
        </div>
        <Button variant="text" disabled={disabled} onClick={() => void run('cancel')}>
          {t('action.cancel')}
        </Button>
        {errorKey ? (
          <span className="field-error" role="alert">
            {t(errorKey)}
          </span>
        ) : null}
      </article>
    )
  }
  return content
}
