import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PeopleResponse } from '../../../shared/types'
import { RefreshProvider } from '../../app/RefreshProvider'
import { SessionProvider } from '../../app/SessionProvider'
import { I18nProvider } from '../../i18n'
import { PeoplePage } from './PeoplePage'

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
}

const people: PeopleResponse = {
  memberCount: 4,
  members: [
    {
      profile: { id: 'p1', displayName: 'Sara', removed: false, hasAvatar: false },
      balance: 0,
      viewerRelation: null,
    },
    {
      profile: { id: 'p2', displayName: 'Nima', removed: false, hasAvatar: false },
      balance: -200,
      viewerRelation: { direction: 'settled', amount: 0 },
    },
    {
      profile: { id: 'p3', displayName: 'Kian', removed: false, hasAvatar: false },
      balance: 150,
      viewerRelation: { direction: 'settled', amount: 0 },
    },
    {
      profile: { id: 'p4', displayName: 'Reza', removed: false, hasAvatar: false },
      balance: 0,
      viewerRelation: { direction: 'owes', amount: 50 },
    },
  ],
}

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('lotf.language', 'en')
  localStorage.setItem('lotf.font', 'app')
  localStorage.setItem('lotf.serverUrl', 'https://lotf.example')
  localStorage.setItem('lotf.deviceToken', 'device-token')
  localStorage.setItem('lotf.profileToken', 'profile-token')
  localStorage.setItem('lotf.activeProfileId', 'p1')
  vi.stubGlobal(
    'fetch',
    vi.fn((input: RequestInfo | URL) => {
      const url = String(input)
      if (url.endsWith('/api/home')) {
        return Promise.resolve(
          jsonResponse({
            profile: { id: 'p1', displayName: 'Sara', cardNumber: null, hasAvatar: false },
            balance: 0,
            pending: [],
          }),
        )
      }
      if (url.endsWith('/api/people')) return Promise.resolve(jsonResponse(people))
      return Promise.reject(new Error(`Unexpected fetch: ${url}`))
    }),
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  localStorage.clear()
})

describe('PeoplePage relation tags', () => {
  it('derives the one-word tag from the same balance shown beside it', async () => {
    render(
      <MemoryRouter>
        <I18nProvider>
          <SessionProvider>
            <RefreshProvider>
              <PeoplePage />
            </RefreshProvider>
          </SessionProvider>
        </I18nProvider>
      </MemoryRouter>,
    )
    await waitFor(() => expect(screen.getByText('Kian')).toBeInTheDocument())
    expect(screen.getByText('3 others · relative to you')).toBeInTheDocument()

    const row = (name: string) => screen.getByText(name).closest('a.row') as HTMLElement
    expect(row('Nima')).toHaveTextContent('Owes')
    expect(row('Nima')).toHaveTextContent('−200 T')
    expect(row('Nima').querySelector('.row-sub')).not.toHaveTextContent('Settled')
    expect(row('Nima').querySelector('.amount')).toHaveClass('loss')

    expect(row('Kian')).toHaveTextContent('Owed')
    expect(row('Kian')).toHaveTextContent('+150 T')
    expect(row('Kian').querySelector('.row-sub')).not.toHaveTextContent('Settled')
    expect(row('Kian').querySelector('.amount')).toHaveClass('profit')

    expect(row('Reza')).toHaveTextContent('Settled')
    expect(row('Reza')).toHaveTextContent('0 T')
    expect(row('Reza').querySelector('.amount')).toHaveClass('muted')
  })
})
