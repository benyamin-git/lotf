import type { ReactNode } from 'react'
import { Outlet, useMatch } from 'react-router'
import { useI18n } from '../i18n'
import { AppHeader } from '../ui/AppHeader'
import { BottomPill } from '../ui/BottomPill'

export interface AppShellProps {
  avatar?: ReactNode
  onAvatarClick?: () => void
}

export function AppShell({ avatar, onAvatarClick }: AppShellProps) {
  const { t } = useI18n()
  const profileMatch = useMatch('/people/:id')
  return (
    <div className="app-shell">
      <div className="glass-backdrop" aria-hidden="true">
        <div className="glass-backdrop-pool" />
        <div className="glass-backdrop-vignette" />
        <div className="glass-backdrop-noise" />
      </div>
      <div className="chrome-stack">
        {profileMatch ? (
          <AppHeader backTo="/people" title={t('nav.profileTitle')} />
        ) : (
          <AppHeader avatar={avatar} onAvatarClick={onAvatarClick} />
        )}
      </div>
      <main className="content">
        <Outlet />
      </main>
      <BottomPill />
    </div>
  )
}
