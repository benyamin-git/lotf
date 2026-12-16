import { useI18n } from '../i18n'

export function HomePlaceholder() {
  const { t } = useI18n()
  return (
    <div className="page-head">
      <h1 className="t-heading">{t('nav.home')}</h1>
    </div>
  )
}

export function PeoplePlaceholder() {
  const { t } = useI18n()
  return (
    <div className="page-head">
      <h1 className="t-heading">{t('people.title')}</h1>
    </div>
  )
}

export function ProfilePlaceholder() {
  const { t } = useI18n()
  return (
    <div className="page-head">
      <h1 className="t-heading">{t('nav.profileTitle')}</h1>
    </div>
  )
}

export function HistoryPlaceholder() {
  const { t } = useI18n()
  return (
    <div className="page-head">
      <h1 className="t-heading">{t('history.title')}</h1>
    </div>
  )
}

export function SettingsPlaceholder() {
  const { t } = useI18n()
  return (
    <div className="page-head">
      <h1 className="t-heading">{t('settings.title')}</h1>
    </div>
  )
}
