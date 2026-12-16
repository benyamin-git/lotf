import { act, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../i18n'
import { invalidateAvatarCache } from './avatarCache'
import { ProfileAvatar } from './ProfileAvatar'

const originalCreateObjectURL = URL.createObjectURL
const originalRevokeObjectURL = URL.revokeObjectURL
let urlCounter = 0

function imageResponse() {
  return {
    ok: true,
    status: 200,
    blob: () =>
      Promise.resolve(new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' })),
  } as Response
}

beforeEach(() => {
  urlCounter = 0
  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    writable: true,
    value: vi.fn(() => `blob:avatar-${(urlCounter += 1)}`),
  })
  Object.defineProperty(URL, 'revokeObjectURL', {
    configurable: true,
    writable: true,
    value: vi.fn(),
  })
})

afterEach(() => {
  invalidateAvatarCache()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    writable: true,
    value: originalCreateObjectURL,
  })
  Object.defineProperty(URL, 'revokeObjectURL', {
    configurable: true,
    writable: true,
    value: originalRevokeObjectURL,
  })
})

describe('ProfileAvatar', () => {
  it('shows initials until loaded and refetches after cache invalidation', async () => {
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(imageResponse()))
    vi.stubGlobal('fetch', fetchMock)
    render(
      <I18nProvider>
        <ProfileAvatar
          profileId="p1"
          hasAvatar
          displayName="Sara"
          token="profile-token"
          serverUrl="https://lotf.example"
        />
      </I18nProvider>,
    )
    const firstImage = await screen.findByRole('img', { name: /Sara/ })
    expect(firstImage).toHaveAttribute('src', 'blob:avatar-1')
    expect(fetchMock).toHaveBeenCalledTimes(1)

    act(() => {
      invalidateAvatarCache('p1')
    })
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2))
    await waitFor(() => {
      expect(screen.getByRole('img', { name: /Sara/ })).toHaveAttribute('src', 'blob:avatar-2')
    })
  })
})
