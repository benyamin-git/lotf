import type { ReactNode } from 'react'
import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router'
import { useI18n } from '../i18n'

export interface AppHeaderProps {
  onAvatarClick?: () => void
  avatar?: ReactNode
  backTo?: string
  title?: string
}

export function AppHeader({ onAvatarClick, avatar, backTo, title }: AppHeaderProps) {
  const { t } = useI18n()
  return (
    <header className="app-head">
      {backTo && title ? (
        <div className="head-left">
          <Link to={backTo} className="icon-btn" aria-label={t('nav.back')}>
            <ArrowLeft className="icon flip-rtl" aria-hidden="true" strokeWidth={1.75} />
          </Link>
          <span className="t-title">{title}</span>
        </div>
      ) : (
        <>
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">
              {t('brand.mark')}
            </span>
            <span>{t('app.name')}</span>
          </div>
          <button
            type="button"
            className="avatar-btn"
            aria-label={t('header.yourProfile')}
            onClick={onAvatarClick}
          >
            {avatar ?? (
              <span className="avatar sm" aria-hidden="true">
                •
              </span>
            )}
          </button>
        </>
      )}
    </header>
  )
}
