import type { FontMode, GlassMode, Language } from '../shared/types'

export const STORAGE_KEYS = {
  language: 'lotf.language',
  font: 'lotf.font',
  glass: 'lotf.glass',
  serverUrl: 'lotf.serverUrl',
  deviceToken: 'lotf.deviceToken',
  profileToken: 'lotf.profileToken',
  activeProfileId: 'lotf.activeProfileId',
} as const

export interface Session {
  serverUrl: string | null
  deviceToken: string | null
  profileToken: string | null
  activeProfileId: string | null
}

function readRaw(key: string): string | null {
  try {
    return globalThis.localStorage.getItem(key)
  } catch {
    // Storage can be unavailable (private mode or blocked cookies).
    return null
  }
}

function writeRaw(key: string, value: string): void {
  try {
    globalThis.localStorage.setItem(key, value)
  } catch {
    // Ignore quota or security errors; the in-memory state still works.
  }
}

function removeRaw(key: string): void {
  try {
    globalThis.localStorage.removeItem(key)
  } catch {
    // Ignore security errors.
  }
}

function nonEmpty(value: string | null): string | null {
  return value && value.length > 0 ? value : null
}

export function readLanguage(): Language {
  return readRaw(STORAGE_KEYS.language) === 'fa' ? 'fa' : 'en'
}

export function saveLanguage(lang: Language): void {
  writeRaw(STORAGE_KEYS.language, lang)
}

export function readFontMode(): FontMode {
  return readRaw(STORAGE_KEYS.font) === 'system' ? 'system' : 'app'
}

export function saveFontMode(font: FontMode): void {
  writeRaw(STORAGE_KEYS.font, font)
}

export const DEFAULT_GLASS: GlassMode = 'on'

export function readGlassMode(): GlassMode {
  return readRaw(STORAGE_KEYS.glass) === 'off' ? 'off' : DEFAULT_GLASS
}

export function saveGlassMode(glass: GlassMode): void {
  writeRaw(STORAGE_KEYS.glass, glass === 'off' ? 'off' : 'on')
}

export function readSession(): Session {
  return {
    serverUrl: nonEmpty(readRaw(STORAGE_KEYS.serverUrl)),
    deviceToken: nonEmpty(readRaw(STORAGE_KEYS.deviceToken)),
    profileToken: nonEmpty(readRaw(STORAGE_KEYS.profileToken)),
    activeProfileId: nonEmpty(readRaw(STORAGE_KEYS.activeProfileId)),
  }
}

export function saveSession(session: Session): void {
  const write = (key: string, value: string | null) => {
    if (value === null) removeRaw(key)
    else writeRaw(key, value)
  }
  write(STORAGE_KEYS.serverUrl, session.serverUrl)
  write(STORAGE_KEYS.deviceToken, session.deviceToken)
  write(STORAGE_KEYS.profileToken, session.profileToken)
  write(STORAGE_KEYS.activeProfileId, session.activeProfileId)
}

export function clearProfileSession(): void {
  removeRaw(STORAGE_KEYS.profileToken)
  removeRaw(STORAGE_KEYS.activeProfileId)
}

export function clearSession(): void {
  removeRaw(STORAGE_KEYS.deviceToken)
  removeRaw(STORAGE_KEYS.profileToken)
  removeRaw(STORAGE_KEYS.activeProfileId)
}
