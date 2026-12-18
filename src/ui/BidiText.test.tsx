import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { PendingItem, TransactionDTO } from '../../shared/types'
import { formatT } from '../lib/format'
import { I18nProvider } from '../i18n'
import { SessionProvider } from '../app/SessionProvider'
import { PendingCard } from '../features/home/PendingCard'
import { BidiText } from './BidiText'
import { FeedCard } from './FeedCard'

const profile = (id: string, displayName: string) => ({
  id,
  displayName,
  removed: false,
  hasAvatar: false,
})

const sara = profile('p1', 'Sara')
const nima = profile('p2', 'Nima')
const kian = profile('p3', 'Kian')

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('lotf.language', 'fa')
})

afterEach(() => {
  localStorage.clear()
  document.documentElement.lang = 'en'
  document.documentElement.dir = 'ltr'
})

function pending(props: Partial<PendingItem> & Pick<PendingItem, 'kind' | 'id'>): PendingItem {
  return {
    profile: nima,
    amount: 100,
    note: '',
    createdAt: '2026-12-18T16:20:00Z',
    ...props,
  } as PendingItem
}

describe('BidiText FA compositions', () => {
  it('isolates names and amounts in profile notes and routes', () => {
    render(
      <I18nProvider>
        <div data-testid="note">
          <BidiText
            k="profile.owesNote"
            vars={{ name: 'Nima', amount: formatT(200, 'fa') }}
            ltr={['amount']}
          />
        </div>
        <div data-testid="route">
          <BidiText k="feed.route" vars={{ from: 'Nima', to: 'Kian' }} />
        </div>
        <div data-testid="sent">
          <BidiText k="pending.transferSent" vars={{ from: 'Nima', to: 'Kian' }} />
        </div>
        <div data-testid="self">
          <BidiText k="pending.selfRoute" vars={{ name: 'Nima' }} />
        </div>
      </I18nProvider>,
    )
    const note = screen.getByTestId('note')
    expect(note.textContent).toBe('Nima ۲۰۰ T بدهکار است')
    const noteBdis = note.querySelectorAll('bdi')
    expect(noteBdis).toHaveLength(2)
    expect(noteBdis[0]).toHaveTextContent('Nima')
    expect(noteBdis[0]).not.toHaveAttribute('dir')
    expect(noteBdis[1]).toHaveTextContent('۲۰۰ T')
    expect(noteBdis[1]).toHaveAttribute('dir', 'ltr')

    const route = screen.getByTestId('route')
    expect(route.textContent).toBe('Nima به Kian')
    expect(route.querySelectorAll('bdi')).toHaveLength(2)

    const sent = screen.getByTestId('sent')
    expect(sent.textContent).toBe('انتقال از Nima به Kian منتظر تأیید Nima است')
    expect(sent.querySelectorAll('bdi')).toHaveLength(3)

    const self = screen.getByTestId('self')
    expect(self.querySelectorAll('bdi')).toHaveLength(1)
    expect(self.textContent).toBe('تو به Nima')
  })
})

describe('PendingCard FA bidi structure', () => {
  it('isolates name, amount and note in an incoming request', () => {
    render(
      <I18nProvider>
        <SessionProvider>
          <PendingCard
            item={
              pending({
                kind: 'request_received',
                id: 'r1',
                note: 'Concert ticket',
              }) as PendingItem
            }
            serverUrl="https://lotf.example"
            profileToken="token"
            offline={false}
            onChanged={() => {}}
          />
        </SessionProvider>
      </I18nProvider>,
    )
    const title = document.querySelector('.pending-title')
    expect(title?.textContent).toBe('Nima از تو ۱۰۰ T درخواست کرده')
    const titleBdis = title?.querySelectorAll('bdi') ?? []
    expect(titleBdis).toHaveLength(2)
    expect(titleBdis[1]).toHaveAttribute('dir', 'ltr')
    const sub = document.querySelector('.pending-sub')
    expect(sub?.textContent).toBe('“Concert ticket” · منتظر پاسخ توست')
    expect(sub?.querySelector('bdi')).toHaveTextContent('“Concert ticket”')
  })

  it('isolates the self route, amount and note in a confirmation card', () => {
    render(
      <I18nProvider>
        <SessionProvider>
          <PendingCard
            item={
              pending({
                kind: 'transfer_confirm',
                id: 't1',
                recordedBy: kian,
                from: sara,
                to: nima,
                amount: 50,
                note: 'Lunch',
                reversesTransactionId: null,
              }) as PendingItem
            }
            serverUrl="https://lotf.example"
            profileToken="token"
            offline={false}
            onChanged={() => {}}
          />
        </SessionProvider>
      </I18nProvider>,
    )
    expect(document.querySelector('.pending-title')?.textContent).toBe(
      'Kian انتقالی از طرف تو ثبت کرده',
    )
    const sub = document.querySelector('.pending-sub')
    expect(sub?.textContent).toBe('تو به Nima · ۵۰ T · “Lunch”')
    const bdis = [...(sub?.querySelectorAll('bdi') ?? [])]
    expect(bdis).toHaveLength(4)
    const amount = bdis.find((node) => node.getAttribute('dir') === 'ltr')
    expect(amount).toHaveTextContent('۵۰ T')
  })
})

describe('FeedCard bidi and citation structure', () => {
  const original: TransactionDTO = {
    id: 't1',
    from: sara,
    to: nima,
    amount: 100,
    note: 'Lunch',
    createdAt: '2026-12-18T16:20:00Z',
    confirmedAt: '2026-12-18T16:20:00Z',
    recordedBy: sara,
    confirmedBy: sara,
    reversesTransactionId: null,
    reversedByTransactionId: 't2',
    reversible: false,
  }
  const reversal: TransactionDTO = {
    id: 't2',
    from: nima,
    to: sara,
    amount: 100,
    note: '',
    createdAt: '2026-12-18T16:21:00Z',
    confirmedAt: '2026-12-18T16:21:00Z',
    recordedBy: nima,
    confirmedBy: nima,
    reversesTransactionId: 't1',
    reversedByTransactionId: null,
    reversible: false,
  }

  it('renders isolated route, amount and plain reversal citation in FA', () => {
    render(
      <I18nProvider>
        <FeedCard
          transaction={reversal}
          token="token"
          serverUrl="https://lotf.example"
          linkedTransaction={original}
        />
      </I18nProvider>,
    )
    expect(document.querySelector('.feed-route')?.textContent).toBe('Nima به Sara')
    expect(document.querySelector('.feed-route')?.querySelectorAll('bdi')).toHaveLength(2)
    const amount = document.querySelector('.amount bdi')
    expect(amount).toHaveTextContent('۱۰۰ T')
    expect(amount).toHaveAttribute('dir', 'ltr')
    const citation = document.querySelector('.feed-citation')
    expect(citation?.textContent).toBe('برگشت از Sara به Nima “Lunch”')
    expect(citation?.querySelectorAll('bdi').length).toBeGreaterThanOrEqual(3)
  })

  it('keeps clear reversal semantics in English', () => {
    localStorage.setItem('lotf.language', 'en')
    render(
      <I18nProvider>
        <FeedCard
          transaction={original}
          token="token"
          serverUrl="https://lotf.example"
          linkedTransaction={reversal}
        />
      </I18nProvider>,
    )
    expect(document.querySelector('.feed-citation')?.textContent).toBe(
      'by reversal on Dec 18, 2026',
    )
    expect(screen.getByText('Reversed')).toBeInTheDocument()
  })
})
