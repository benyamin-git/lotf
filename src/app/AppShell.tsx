import { useRef, type ReactNode } from 'react'
import { Outlet, useMatch } from 'react-router'
import { usePullToRefresh } from '../data/usePullToRefresh'
import { useI18n } from '../i18n'
import { AppHeader } from '../ui/AppHeader'
import { Backdrop } from '../ui/Backdrop'
import { BottomPill } from '../ui/BottomPill'
import { useRefreshControl } from './RefreshProvider'

export interface AppShellProps {
  avatar?: ReactNode
  onAvatarClick?: () => void
}

export function AppShell({ avatar, onAvatarClick }: AppShellProps) {
  const { t } = useI18n()
  const { refresh } = useRefreshControl()
  const pullHandlers = usePullToRefresh(refresh)
  const profileMatch = useMatch('/people/:id')
  const mainRef = useRef<HTMLElement>(null)
  return (
    <div className="app-shell">
      <a
        href="#main"
        className="skip-link"
        onClick={(event) => {
          event.preventDefault()
          mainRef.current?.focus({ preventScroll: true })
        }}
      >
        {t('shell.skipToMain')}
      </a>
      <Backdrop />
      <div className="glass-chrome-stack">
        {profileMatch ? (
          <AppHeader backTo="/people" title={t('nav.profileTitle')} />
        ) : (
          <AppHeader avatar={avatar} onAvatarClick={onAvatarClick} />
        )}
      </div>
      <main
        ref={mainRef}
        id="main"
        tabIndex={-1}
        data-viewport-scroll=""
        className="content"
        {...pullHandlers}
      >
        <Outlet />
      </main>
      <BottomPill />
    </div>
  )
}
