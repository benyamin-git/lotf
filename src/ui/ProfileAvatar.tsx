import { useEffect, useSyncExternalStore } from 'react'
import { useI18n } from '../i18n'
import {
  getAvatarCacheRevision,
  getAvatarUrl,
  loadAvatar,
  subscribeAvatarCache,
} from './avatarCache'

export type AvatarSize = 'xs' | 'sm' | 'md' | 'lg'

export interface ProfileAvatarProps {
  profileId: string
  hasAvatar: boolean
  displayName: string | null
  token: string
  serverUrl: string
  size?: AvatarSize
}

function initialFor(displayName: string | null): string {
  if (!displayName) return '•'
  const first = Array.from(displayName.trim())[0]
  return first ? first.toLocaleUpperCase() : '•'
}

export function ProfileAvatar({
  profileId,
  hasAvatar,
  displayName,
  token,
  serverUrl,
  size = 'md',
}: ProfileAvatarProps) {
  const { t } = useI18n()
  useSyncExternalStore(subscribeAvatarCache, getAvatarCacheRevision)
  const url = hasAvatar && profileId ? getAvatarUrl(serverUrl, profileId) : null

  useEffect(() => {
    if (!hasAvatar || !profileId || !token || !serverUrl) return
    if (getAvatarUrl(serverUrl, profileId)) return
    void loadAvatar(serverUrl, profileId, token)
  }, [hasAvatar, profileId, serverUrl, token])

  const sizeClass = size === 'md' ? '' : ` ${size}`
  if (url) {
    return (
      <img
        className={`avatar${sizeClass} avatar-img`}
        src={url}
        alt={t('settings.avatarAlt', { name: displayName ?? t('member.removed') })}
      />
    )
  }
  return (
    <span className={`avatar${sizeClass}`} aria-hidden="true">
      {initialFor(displayName)}
    </span>
  )
}
