import { useCallback, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { SessionProvider, useSession } from './app/SessionProvider'
import { AppShell } from './app/AppShell'
import {
  HistoryPlaceholder,
  PeoplePlaceholder,
  ProfilePlaceholder,
  SettingsPlaceholder,
} from './app/placeholder-pages'
import { HomePage } from './features/home/HomePage'
import { OnboardingWizard } from './features/onboarding/OnboardingWizard'
import { ProfileSwitcherSheet } from './features/profiles/ProfileSwitcherSheet'
import { useI18n } from './i18n'
import { ProfileAvatar } from './ui/ProfileAvatar'

const basename = import.meta.env.BASE_URL.replace(/\/$/, '') || '/'

function Backdrop() {
  return (
    <div className="glass-backdrop" aria-hidden="true">
      <div className="glass-backdrop-pool" />
      <div className="glass-backdrop-vignette" />
      <div className="glass-backdrop-noise" />
    </div>
  )
}

function SplashScreen() {
  const { t } = useI18n()
  return (
    <div className="app-shell">
      <Backdrop />
      <div className="wizard" role="status" aria-live="polite">
        <span className="t-prose muted">{t('loading')}</span>
      </div>
    </div>
  )
}

function AuthenticatedShell() {
  const { serverUrl, profileToken, activeProfile, activeProfileId } = useSession()
  const [switcherOpen, setSwitcherOpen] = useState(false)
  const closeSwitcher = useCallback(() => setSwitcherOpen(false), [])
  const avatar =
    activeProfile && profileToken && serverUrl ? (
      <ProfileAvatar
        profileId={activeProfile.id}
        hasAvatar={activeProfile.hasAvatar}
        displayName={activeProfile.displayName}
        token={profileToken}
        serverUrl={serverUrl}
        size="sm"
      />
    ) : undefined
  return (
    <>
      <AppShell
        key={activeProfileId ?? 'none'}
        avatar={avatar}
        onAvatarClick={() => setSwitcherOpen(true)}
      />
      {switcherOpen ? <ProfileSwitcherSheet open onClose={closeSwitcher} /> : null}
    </>
  )
}

function AppGate() {
  const { phase, wizardStart } = useSession()
  if (phase === 'loading') return <SplashScreen />
  if (phase === 'wizard') {
    return <OnboardingWizard key={`wizard-${wizardStart}`} start={wizardStart} />
  }
  if (phase === 'profileGate') {
    return <OnboardingWizard key="profile-gate" start="profile" />
  }
  return (
    <Routes>
      <Route element={<AuthenticatedShell />}>
        <Route path="/home" element={<HomePage />} />
        <Route path="/people" element={<PeoplePlaceholder />} />
        <Route path="/people/:id" element={<ProfilePlaceholder />} />
        <Route path="/history" element={<HistoryPlaceholder />} />
        <Route path="/settings" element={<SettingsPlaceholder />} />
        <Route path="*" element={<Navigate to="/home" replace />} />
      </Route>
    </Routes>
  )
}

export default function App() {
  return (
    <BrowserRouter basename={basename}>
      <SessionProvider>
        <AppGate />
      </SessionProvider>
    </BrowserRouter>
  )
}
