import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RefreshProvider } from '../../app/RefreshProvider'
import { SessionProvider } from '../../app/SessionProvider'
import { I18nProvider } from '../../i18n'
import { ProfilePage } from './ProfilePage'

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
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
            balance: 50,
            pending: [],
          }),
        )
      }
      if (url.endsWith('/api/profiles/p2')) {
        return Promise.resolve(
          jsonResponse({
            profile: {
              id: 'p2',
              displayName: 'Nima',
              removed: false,
              hasAvatar: false,
              cardNumber: null,
              balance: -200,
            },
            relations: [
              {
                profile: {
                  id: 'p3',
                  displayName: 'Kian',
                  removed: false,
                  hasAvatar: false,
                },
                direction: 'owes',
                amount: 150,
              },
            ],
            history: [],
          }),
        )
      }
      return Promise.reject(new Error(`Unexpected fetch: ${url}`))
    }),
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  localStorage.clear()
})

describe('ProfilePage balance tone', () => {
  it('uses loss colour and explicit text for a negative hero balance', async () => {
    render(
      <MemoryRouter initialEntries={['/people/p2']}>
        <I18nProvider>
          <SessionProvider>
            <RefreshProvider>
              <Routes>
                <Route path="/people/:id" element={<ProfilePage />} />
              </Routes>
            </RefreshProvider>
          </SessionProvider>
        </I18nProvider>
      </MemoryRouter>,
    )
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Nima' })).toBeInTheDocument())
    const hero = document.querySelector('.profile-hero') as HTMLElement
    const value = hero.querySelector('.balance-block .t-numeric') as HTMLElement
    expect(value).toHaveTextContent('−200 T')
    expect(value).toHaveClass('loss')
    expect(value).not.toHaveClass('accent-value')
    expect(hero).toHaveTextContent('Nima owes 200 T')
    const relationAmount = document.querySelector('.relation-amount') as HTMLElement
    expect(relationAmount).toHaveClass('loss')
    expect(relationAmount).toHaveTextContent('−150 T')
    expect(document.querySelector('.relation-word')).toHaveClass('loss')
  })
})
