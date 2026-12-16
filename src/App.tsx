import { useCallback, useState } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { RefreshProvider } from './app/RefreshProvider'
import { SessionProvider, useSession } from './app/SessionProvider'
import { AppShell } from './app/AppShell'
import { HistoryPage } from './features/history/HistoryPage'
import { HomePage } from './features/home/HomePage'
import { OnboardingWizard } from './features/onboarding/OnboardingWizard'
import { PeoplePage } from './features/people/PeoplePage'
import { ProfilePage } from './features/profile/ProfilePage'
import { ProfileSwitcherSheet } from './features/profiles/ProfileSwitcherSheet'
import { SettingsPage } from './features/settings/SettingsPage'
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
    <RefreshProvider>
      <AppShell
        key={activeProfileId ?? 'none'}
        avatar={avatar}
        onAvatarClick={() => setSwitcherOpen(true)}
      />
      {switcherOpen ? <ProfileSwitcherSheet open onClose={closeSwitcher} /> : null}
    </RefreshProvider>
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
        <Route path="/people" element={<PeoplePage />} />
        <Route path="/people/:id" element={<ProfilePage />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/settings" element={<SettingsPage />} />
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
