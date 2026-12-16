import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SessionProvider } from '../../app/SessionProvider'
import { I18nProvider } from '../../i18n'
import { SettingsPage } from './SettingsPage'

const stale = { id: 'p1', displayName: 'Sara', cardNumber: '1111222233334444', hasAvatar: false }
const fresh = { id: 'p1', displayName: 'Sara', cardNumber: '6037991234567890', hasAvatar: false }

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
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
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  localStorage.clear()
  document.documentElement.lang = 'en'
  document.documentElement.dir = 'ltr'
  document.documentElement.dataset.font = 'app'
})

describe('EditProfileSheet', () => {
  it('loads the fresh profile before editing so stale fields are not sent back', async () => {
    let homeCalls = 0
    const calls: Array<{ url: string; init?: RequestInit }> = []
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input)
      calls.push({ url, init })
      if (url.endsWith('/api/home')) {
        homeCalls += 1
        return Promise.resolve(
          jsonResponse({
            profile: homeCalls === 1 ? stale : fresh,
            balance: 0,
            pending: [],
          }),
        )
      }
      if (url.endsWith('/api/me') && init?.method === 'PATCH') {
        const body = JSON.parse(String(init.body)) as {
          displayName: string
          cardNumber: string | null
        }
        return Promise.resolve(
          jsonResponse({
            profile: { ...fresh, displayName: body.displayName, cardNumber: body.cardNumber },
          }),
        )
      }
      return Promise.reject(new Error(`Unexpected fetch: ${url}`))
    })
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={['/settings']}>
        <I18nProvider>
          <SessionProvider>
            <SettingsPage />
          </SessionProvider>
        </I18nProvider>
      </MemoryRouter>,
    )
    await screen.findByText('Sara')
    await user.click(screen.getByRole('button', { name: /Edit profile/ }))
    const cardInput = await screen.findByLabelText('Bank card')
    await waitFor(() => expect(cardInput).toHaveValue('6037 9912 3456 7890'))
    const nameInput = screen.getByLabelText('Display name')
    await user.clear(nameInput)
    await user.type(nameInput, 'Sara Updated')
    await user.click(screen.getByRole('button', { name: 'Save changes' }))
    await waitFor(() => {
      const patch = calls.find(
        (call) => call.url.endsWith('/api/me') && call.init?.method === 'PATCH',
      )
      expect(patch).toBeDefined()
      expect(JSON.parse(String(patch?.init?.body))).toEqual({
        displayName: 'Sara Updated',
        cardNumber: '6037991234567890',
      })
    })
    expect(homeCalls).toBeGreaterThanOrEqual(2)
  })
})
