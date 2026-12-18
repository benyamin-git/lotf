import { History, Home, Settings, Users } from 'lucide-react'
import { NavLink } from 'react-router'
import { useI18n } from '../i18n'
import type { TranslationKey } from '../i18n'

const ITEMS: Array<{ to: string; labelKey: TranslationKey; Icon: typeof Home }> = [
  { to: '/home', labelKey: 'nav.home', Icon: Home },
  { to: '/people', labelKey: 'nav.people', Icon: Users },
  { to: '/history', labelKey: 'nav.history', Icon: History },
  { to: '/settings', labelKey: 'nav.settings', Icon: Settings },
]

export function BottomPill() {
  const { t } = useI18n()
  return (
    <nav className="bottom-pill glass-panel glass-chrome" aria-label={t('nav.main')}>
      {ITEMS.map(({ to, labelKey, Icon }) => (
        <NavLink
          key={to}
          to={to}
          className={({ isActive }) => `pill-item${isActive ? ' active' : ''}`}
        >
          <Icon className="icon" aria-hidden="true" strokeWidth={1.75} />
          <span>{t(labelKey)}</span>
        </NavLink>
      ))}
    </nav>
  )
}
