import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { readSession } from '../preferences'
import { SessionProvider, useSession } from './SessionProvider'

function Harness() {
  const session = useSession()
  return (
    <div>
      <span data-testid="phase">{session.phase}</span>
      <span data-testid="profile">{session.activeProfile?.displayName ?? 'none'}</span>
      <button
        type="button"
        onClick={() =>
          session.signIn('https://lotf.example', 'device-token', 'profile-token', 'p1', {
            id: 'p1',
            displayName: 'Sara',
            cardNumber: null,
            hasAvatar: false,
          })
        }
      >
        signIn
      </button>
      <button
        type="button"
        onClick={() =>
          session.setActiveProfile('profile-token-2', 'p2', {
            id: 'p2',
            displayName: 'Nima',
            cardNumber: null,
            hasAvatar: false,
          })
        }
      >
        switch
      </button>
      <button type="button" onClick={() => session.updateProfileToken('rotated-token')}>
        rotate
      </button>
      <button type="button" onClick={() => session.invalidateProfileSession()}>
        profileExpired
      </button>
      <button type="button" onClick={() => session.forgetDevice()}>
        forget
      </button>
      <button type="button" onClick={() => session.changeServer()}>
        changeServer
      </button>
    </div>
  )
}

beforeEach(() => {
  localStorage.clear()
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('SessionProvider storage transitions', () => {
  it('persists sign-in, token rotation, profile switching, expiry, forget and change server', async () => {
    const user = userEvent.setup()
    render(
      <SessionProvider>
        <Harness />
      </SessionProvider>,
    )
    expect(screen.getByTestId('phase')).toHaveTextContent('wizard')

    await user.click(screen.getByRole('button', { name: 'signIn' }))
    expect(screen.getByTestId('phase')).toHaveTextContent('signedIn')
    expect(readSession()).toEqual({
      serverUrl: 'https://lotf.example',
      deviceToken: 'device-token',
      profileToken: 'profile-token',
      activeProfileId: 'p1',
    })

    await user.click(screen.getByRole('button', { name: 'rotate' }))
    expect(readSession().profileToken).toBe('rotated-token')

    await user.click(screen.getByRole('button', { name: 'switch' }))
    expect(readSession()).toMatchObject({
      profileToken: 'profile-token-2',
      activeProfileId: 'p2',
    })

    await user.click(screen.getByRole('button', { name: 'profileExpired' }))
    expect(screen.getByTestId('phase')).toHaveTextContent('profileGate')
    expect(readSession()).toEqual({
      serverUrl: 'https://lotf.example',
      deviceToken: 'device-token',
      profileToken: null,
      activeProfileId: null,
    })

    await user.click(screen.getByRole('button', { name: 'forget' }))
    expect(screen.getByTestId('phase')).toHaveTextContent('wizard')
    expect(readSession()).toEqual({
      serverUrl: 'https://lotf.example',
      deviceToken: null,
      profileToken: null,
      activeProfileId: null,
    })
    expect(localStorage.getItem('lotf.serverUrl')).toBe('https://lotf.example')

    await user.click(screen.getByRole('button', { name: 'signIn' }))
    await user.click(screen.getByRole('button', { name: 'changeServer' }))
    expect(screen.getByTestId('phase')).toHaveTextContent('wizard')
    expect(readSession()).toEqual({
      serverUrl: 'https://lotf.example',
      deviceToken: null,
      profileToken: null,
      activeProfileId: null,
    })
  })

  it('hydrates the active profile from cached home when boot is offline', async () => {
    localStorage.setItem('lotf.serverUrl', 'https://lotf.example')
    localStorage.setItem('lotf.deviceToken', 'device-token')
    localStorage.setItem('lotf.profileToken', 'profile-token')
    localStorage.setItem('lotf.activeProfileId', 'p1')
    localStorage.setItem(
      'lotf.cache.v1.p1.home',
      JSON.stringify({
        profile: { id: 'p1', displayName: 'Sara', cardNumber: null, hasAvatar: false },
        balance: 0,
        pending: [],
      }),
    )
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')))
    render(
      <SessionProvider>
        <Harness />
      </SessionProvider>,
    )
    await screen.findByTestId('profile')
    await vi.waitFor(() => expect(screen.getByTestId('phase')).toHaveTextContent('signedIn'))
    expect(screen.getByTestId('profile')).toHaveTextContent('Sara')
  })
})
