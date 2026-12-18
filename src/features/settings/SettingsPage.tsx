import { useState } from 'react'
import { Check, ChevronRight, Server } from 'lucide-react'
import type { FontMode, GlassMode } from '../../../shared/types'
import { useSession } from '../../app/SessionProvider'
import { useOnline } from '../../data/useOnline'
import { useI18n } from '../../i18n'
import { readFontMode, readGlassMode, saveFontMode, saveGlassMode } from '../../preferences'
import { applyDocumentPreferences } from '../../theme/appInit'
import { Chip } from '../../ui/Chip'
import { ConfirmSheet } from '../../ui/ConfirmSheet'
import { ProfileAvatar } from '../../ui/ProfileAvatar'
import { ToggleField } from '../../ui/ToggleField'
import { ChangePinSheet } from './ChangePinSheet'
import { EditProfileSheet } from './EditProfileSheet'

type ConfirmAction = 'forget' | 'changeServer' | null

export function SettingsPage() {
  const { t, lang, setLang } = useI18n()
  const { serverUrl, profileToken, activeProfile, forgetDevice, changeServer } = useSession()
  const [fontMode, setFontMode] = useState<FontMode>(() => readFontMode())
  const [glassMode, setGlassMode] = useState<GlassMode>(() => readGlassMode())
  const [editOpen, setEditOpen] = useState(false)
  const [pinOpen, setPinOpen] = useState(false)
  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null)
  const offline = !useOnline()

  function chooseFont(next: FontMode) {
    saveFontMode(next)
    applyDocumentPreferences(lang, next, glassMode)
    setFontMode(next)
  }

  function chooseGlass(next: GlassMode) {
    saveGlassMode(next)
    applyDocumentPreferences(lang, fontMode, next)
    setGlassMode(next)
  }

  return (
    <div className="settings-page">
      <h1 className="t-heading page-title">{t('settings.title')}</h1>
      {offline ? (
        <section className="glass-sub offline-banner" aria-live="polite">
          <Chip tone="warning">{t('offline.title')}</Chip>
          <span className="t-micro muted">{t('offline.body')}</span>
        </section>
      ) : null}
      <section className="section">
        <div className="section-head">
          <span className="t-label">{t('settings.profileSection')}</span>
        </div>
        <div className="group glass-sub">
          <button
            type="button"
            className="row row-btn two-line"
            disabled={offline}
            onClick={() => setEditOpen(true)}
          >
            {activeProfile && profileToken && serverUrl ? (
              <ProfileAvatar
                profileId={activeProfile.id}
                hasAvatar={activeProfile.hasAvatar}
                displayName={activeProfile.displayName}
                token={profileToken}
                serverUrl={serverUrl}
                size="sm"
              />
            ) : (
              <span className="avatar sm glass-tile" aria-hidden="true">
                •
              </span>
            )}
            <span className="row-main">
              <span className="row-title">{activeProfile?.displayName ?? ''}</span>
              <span className="row-sub">{t('settings.editProfile')}</span>
            </span>
            <span className="row-trail">
              <ChevronRight className="icon flip-rtl" aria-hidden="true" />
            </span>
          </button>
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <span className="t-label">{t('settings.appearance')}</span>
        </div>
        <div className="glass-sub pref-card">
          <div className="pref-block">
            <span className="t-label muted">{t('settings.language')}</span>
            <div className="choice-grid">
              <button
                type="button"
                className={`select-card glass-sub compact${lang === 'en' ? ' selected' : ''}`}
                aria-pressed={lang === 'en'}
                onClick={() => setLang('en')}
              >
                <span className="choice-label">{t('language.english')}</span>
                {lang === 'en' ? <Check className="icon check" aria-hidden="true" /> : null}
              </button>
              <button
                type="button"
                className={`select-card glass-sub compact${lang === 'fa' ? ' selected' : ''}`}
                aria-pressed={lang === 'fa'}
                onClick={() => setLang('fa')}
              >
                <span className="choice-label lang-fa" lang="fa">
                  {t('language.farsi')}
                </span>
                {lang === 'fa' ? <Check className="icon check" aria-hidden="true" /> : null}
              </button>
            </div>
          </div>
          <div className="pref-block pref-divider">
            <span className="t-label muted">{t('settings.font')}</span>
            <div className="choice-grid">
              <button
                type="button"
                className={`select-card glass-sub font-card${fontMode === 'app' ? ' selected' : ''}`}
                aria-pressed={fontMode === 'app'}
                onClick={() => chooseFont('app')}
              >
                <span className="font-sample app" aria-hidden="true">
                  Aa 123
                </span>
                <span className="choice-label">
                  <span>{t('settings.fontApp')}</span>
                  {fontMode === 'app' ? <Check className="icon check" aria-hidden="true" /> : null}
                </span>
              </button>
              <button
                type="button"
                className={`select-card glass-sub font-card${fontMode === 'system' ? ' selected' : ''}`}
                aria-pressed={fontMode === 'system'}
                onClick={() => chooseFont('system')}
              >
                <span className="font-sample system" aria-hidden="true">
                  Aa 123
                </span>
                <span className="choice-label">
                  <span>{t('settings.fontSystem')}</span>
                  {fontMode === 'system' ? (
                    <Check className="icon check" aria-hidden="true" />
                  ) : null}
                </span>
              </button>
            </div>
          </div>
          <div className="pref-block pref-divider">
            <ToggleField
              label={t('settings.glass')}
              hint={t('settings.glassDescription')}
              checked={glassMode === 'on'}
              onChange={(checked) => chooseGlass(checked ? 'on' : 'off')}
            />
          </div>
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <span className="t-label">{t('settings.security')}</span>
        </div>
        <div className="group glass-sub">
          <button
            type="button"
            className="row row-btn"
            disabled={offline}
            onClick={() => setPinOpen(true)}
          >
            <span className="row-main">
              <span className="row-title">{t('settings.changePin')}</span>
              <span className="row-sub">{t('settings.changePinSub')}</span>
            </span>
            <span className="row-trail">
              <ChevronRight className="icon flip-rtl" aria-hidden="true" />
            </span>
          </button>
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <span className="t-label">{t('settings.server')}</span>
        </div>
        <div className="group glass-sub">
          <div className="row two-line">
            <span className="row-icon glass-tile">
              <Server className="icon" aria-hidden="true" strokeWidth={1.75} />
            </span>
            <div className="row-main">
              <span className="row-title">{t('settings.serverLabel')}</span>
              <span className="row-sub num server-url">
                <bdi dir="ltr">{serverUrl ?? ''}</bdi>
              </span>
            </div>
          </div>
          <div className="server-actions">
            <button
              type="button"
              className="btn btn-text"
              onClick={() => setConfirmAction('changeServer')}
            >
              {t('settings.changeServer')}
            </button>
            <button
              type="button"
              className="btn btn-text btn-loss"
              onClick={() => setConfirmAction('forget')}
            >
              {t('settings.forgetDevice')}
            </button>
          </div>
        </div>
      </section>

      <div className="about-line">{t('settings.version', { version: __APP_VERSION__ })}</div>

      {editOpen ? <EditProfileSheet open onClose={() => setEditOpen(false)} /> : null}
      {pinOpen ? <ChangePinSheet open onClose={() => setPinOpen(false)} /> : null}
      {confirmAction === 'forget' ? (
        <ConfirmSheet
          open
          title={t('settings.forgetTitle')}
          body={t('settings.forgetBody')}
          confirmLabel={t('settings.forgetConfirm')}
          destructive
          onClose={() => setConfirmAction(null)}
          onConfirm={() => {
            setConfirmAction(null)
            forgetDevice()
          }}
        />
      ) : null}
      {confirmAction === 'changeServer' ? (
        <ConfirmSheet
          open
          title={t('settings.changeServerTitle')}
          body={t('settings.changeServerBody')}
          confirmLabel={t('settings.changeServerConfirm')}
          destructive
          onClose={() => setConfirmAction(null)}
          onConfirm={() => {
            setConfirmAction(null)
            changeServer()
          }}
        />
      ) : null}
    </div>
  )
}
