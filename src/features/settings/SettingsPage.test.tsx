import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SessionProvider } from '../../app/SessionProvider'
import { I18nProvider } from '../../i18n'
import { SettingsPage } from './SettingsPage'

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
    vi.fn().mockImplementation((input: RequestInfo | URL) => {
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
      return Promise.reject(new Error(`Unexpected fetch: ${url}`))
    }),
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  localStorage.clear()
  document.documentElement.lang = 'en'
  document.documentElement.dir = 'ltr'
  document.documentElement.dataset.font = 'app'
  document.documentElement.dataset.glass = 'on'
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true })
})

describe('SettingsPage preferences', () => {
  it('persists language, font and glass choices live with no theme or accent controls', async () => {
    const user = userEvent.setup()
    render(
      <MemoryRouter initialEntries={['/settings']}>
        <I18nProvider>
          <SessionProvider>
            <Routes>
              <Route path="/settings" element={<SettingsPage />} />
            </Routes>
          </SessionProvider>
        </I18nProvider>
      </MemoryRouter>,
    )
    await screen.findByText('Sara')
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument()
    expect(screen.getByText(`Lotf · v${__APP_VERSION__}`)).toBeInTheDocument()
    expect(screen.queryByText(/theme|accent/i)).not.toBeInTheDocument()

    const glassSwitch = screen.getByRole('switch', { name: 'Glass effects' })
    expect(glassSwitch).toHaveAttribute('aria-checked', 'true')
    expect(glassSwitch).toHaveAccessibleDescription(
      'Translucent panels over a soft backdrop. Turn off for flat, opaque surfaces.',
    )
    await user.click(glassSwitch)
    expect(localStorage.getItem('lotf.glass')).toBe('off')
    expect(document.documentElement.dataset.glass).toBe('off')
    expect(glassSwitch).toHaveAttribute('aria-checked', 'false')
    await user.click(glassSwitch)
    expect(localStorage.getItem('lotf.glass')).toBe('on')
    expect(document.documentElement.dataset.glass).toBe('on')
    expect(glassSwitch).toHaveAttribute('aria-checked', 'true')

    await user.click(screen.getByRole('button', { name: 'فارسی' }))
    expect(localStorage.getItem('lotf.language')).toBe('fa')
    expect(document.documentElement.lang).toBe('fa')
    expect(document.documentElement.dir).toBe('rtl')
    expect(screen.getByRole('heading', { name: 'تنظیمات' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'English' }))
    expect(localStorage.getItem('lotf.language')).toBe('en')
    expect(document.documentElement.lang).toBe('en')
    expect(document.documentElement.dir).toBe('ltr')

    await user.click(screen.getByRole('button', { name: 'System font' }))
    expect(localStorage.getItem('lotf.font')).toBe('system')
    expect(document.documentElement.dataset.font).toBe('system')

    await user.click(screen.getByRole('button', { name: 'App font' }))
    expect(localStorage.getItem('lotf.font')).toBe('app')
    expect(document.documentElement.dataset.font).toBe('app')
  })

  it('shows the offline banner and disables network write actions offline', async () => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false })
    render(
      <MemoryRouter initialEntries={['/settings']}>
        <I18nProvider>
          <SessionProvider>
            <Routes>
              <Route path="/settings" element={<SettingsPage />} />
            </Routes>
          </SessionProvider>
        </I18nProvider>
      </MemoryRouter>,
    )
    await screen.findByText('Sara')
    expect(screen.getByText('Offline')).toBeInTheDocument()
    expect(screen.getByText('Saved data. Reconnect to edit.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Edit profile/ })).toBeDisabled()
    expect(screen.getByRole('button', { name: /Change PIN/ })).toBeDisabled()
  })
})
