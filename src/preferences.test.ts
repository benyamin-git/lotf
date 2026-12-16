import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  clearProfileSession,
  clearSession,
  readFontMode,
  readLanguage,
  readSession,
  saveFontMode,
  saveLanguage,
  saveSession,
} from './preferences'

beforeEach(() => {
  localStorage.clear()
})

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

describe('language and font preferences', () => {
  it('defaults to English and App font', () => {
    expect(readLanguage()).toBe('en')
    expect(readFontMode()).toBe('app')
    expect(localStorage.getItem('lotf.language')).toBeNull()
  })

  it('persists valid values and ignores invalid stored values', () => {
    saveLanguage('fa')
    saveFontMode('system')
    expect(localStorage.getItem('lotf.language')).toBe('fa')
    expect(localStorage.getItem('lotf.font')).toBe('system')
    expect(readLanguage()).toBe('fa')
    expect(readFontMode()).toBe('system')

    localStorage.setItem('lotf.language', 'fr')
    localStorage.setItem('lotf.font', 'serif')
    expect(readLanguage()).toBe('en')
    expect(readFontMode()).toBe('app')
  })
})

describe('session preferences', () => {
  it('round-trips session values and clears profile-only state', () => {
    expect(readSession()).toEqual({
      serverUrl: null,
      deviceToken: null,
      profileToken: null,
      activeProfileId: null,
    })
    saveSession({
      serverUrl: 'https://lotf.example.workers.dev',
      deviceToken: 'device-token',
      profileToken: 'profile-token',
      activeProfileId: 'profile-1',
    })
    expect(readSession()).toEqual({
      serverUrl: 'https://lotf.example.workers.dev',
      deviceToken: 'device-token',
      profileToken: 'profile-token',
      activeProfileId: 'profile-1',
    })
    clearProfileSession()
    expect(readSession()).toEqual({
      serverUrl: 'https://lotf.example.workers.dev',
      deviceToken: 'device-token',
      profileToken: null,
      activeProfileId: null,
    })
  })

  it('forget-device clear keeps the server URL, language and font prefill', () => {
    saveLanguage('fa')
    saveFontMode('system')
    saveSession({
      serverUrl: 'https://lotf.example.workers.dev',
      deviceToken: 'device-token',
      profileToken: 'profile-token',
      activeProfileId: 'profile-1',
    })
    clearSession()
    expect(readSession()).toEqual({
      serverUrl: 'https://lotf.example.workers.dev',
      deviceToken: null,
      profileToken: null,
      activeProfileId: null,
    })
    expect(readLanguage()).toBe('fa')
    expect(readFontMode()).toBe('system')
  })

  it('saveSession removes keys explicitly set to null', () => {
    saveSession({
      serverUrl: 'https://x.example',
      deviceToken: 'd',
      profileToken: 'p',
      activeProfileId: 'a',
    })
    saveSession({ serverUrl: null, deviceToken: 'd', profileToken: null, activeProfileId: null })
    expect(localStorage.getItem('lotf.serverUrl')).toBeNull()
    expect(localStorage.getItem('lotf.profileToken')).toBeNull()
    expect(localStorage.getItem('lotf.activeProfileId')).toBeNull()
    expect(localStorage.getItem('lotf.deviceToken')).toBe('d')
  })

  it('is safe when localStorage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota')
    })
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('denied')
    })
    expect(readLanguage()).toBe('en')
    expect(readFontMode()).toBe('app')
    expect(readSession()).toEqual({
      serverUrl: null,
      deviceToken: null,
      profileToken: null,
      activeProfileId: null,
    })
    expect(() => saveLanguage('fa')).not.toThrow()
    expect(() => saveFontMode('system')).not.toThrow()
    expect(() =>
      saveSession({
        serverUrl: 'https://x.example',
        deviceToken: 'd',
        profileToken: 'p',
        activeProfileId: 'a',
      }),
    ).not.toThrow()
    expect(() => clearProfileSession()).not.toThrow()
    expect(() => clearSession()).not.toThrow()
  })
})
