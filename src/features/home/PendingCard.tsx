import { Fragment, useState } from 'react'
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
import { BidiText } from '../../ui/BidiText'
import { Button } from '../../ui/Button'

export interface PendingCardProps {
  item: PendingItem
  serverUrl: string
  profileToken: string
  offline: boolean
  onChanged: () => void | Promise<void>
}

type Action = 'accept' | 'decline' | 'confirm' | 'cancel'

function joinParts(parts: ReactNode[]) {
  const present = parts.filter((part) => part !== null && part !== undefined && part !== false)
  return present.map((part, index) => (
    <Fragment key={index}>
      {index > 0 ? ' · ' : null}
      {part}
    </Fragment>
  ))
}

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
  const noteNode = item.note ? <bdi key="note">“{item.note}”</bdi> : null
  const amountNode = (
    <bdi key="amount" dir="ltr">
      {formatT(item.amount)}
    </bdi>
  )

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

  let content: ReactNode
  if (item.kind === 'request_received') {
    const name = refName(item.profile)
    content = (
      <article className="glass-sub pending-card">
        <div>
          <div className="pending-title">
            <BidiText
              k="pending.requestReceived"
              vars={{ name, amount: formatT(item.amount) }}
              ltr={['amount']}
            />
          </div>
          <div className="pending-sub">
            {joinParts([noteNode, <bdi key="waiting">{t('pending.waitingForAnswer')}</bdi>])}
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
        <div className="pending-title">
          <BidiText
            k="pending.requestSent"
            vars={{ name, amount: formatT(item.amount) }}
            ltr={['amount']}
          />
        </div>
        <div className="pending-meta-row">
          <div className="pending-sub">
            {joinParts([
              noteNode,
              <bdi key="waiting">
                <BidiText k="pending.waitingFor" vars={{ name }} />
              </bdi>,
            ])}
          </div>
          <Button variant="text" disabled={disabled} onClick={() => void run('cancel')}>
            {t('action.cancel')}
          </Button>
        </div>
        {errorKey ? (
          <span className="field-error" role="alert">
            {t(errorKey)}
          </span>
        ) : null}
      </article>
    )
  } else if (item.kind === 'transfer_confirm') {
    const toName = refName(item.to)
    const subParts: ReactNode[] = [
      <bdi key="route">
        <BidiText k="pending.selfRoute" vars={{ name: toName }} />
      </bdi>,
      amountNode,
    ]
    if (item.note) subParts.push(noteNode)
    if (item.reversesTransactionId) {
      subParts.push(<bdi key="reversal">{t('pending.reversal')}</bdi>)
    }
    content = (
      <article className="glass-sub pending-card">
        <div>
          <div className="pending-title">
            <BidiText k="pending.transferConfirm" vars={{ name: refName(item.recordedBy) }} />
          </div>
          <div className="pending-sub">{joinParts(subParts)}</div>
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
    const subParts: ReactNode[] = [
      <bdi key="route">
        <BidiText k="feed.route" vars={{ from: fromName, to: toName }} />
      </bdi>,
      amountNode,
    ]
    if (item.note) subParts.push(noteNode)
    if (item.reversesTransactionId) {
      subParts.push(<bdi key="reversal">{t('pending.reversal')}</bdi>)
    }
    content = (
      <article className="glass-sub pending-card pending-out">
        <div className="pending-title">
          <BidiText k="pending.transferSent" vars={{ from: fromName, to: toName }} />
        </div>
        <div className="pending-meta-row">
          <div className="pending-sub">{joinParts(subParts)}</div>
          <Button variant="text" disabled={disabled} onClick={() => void run('cancel')}>
            {t('action.cancel')}
          </Button>
        </div>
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
