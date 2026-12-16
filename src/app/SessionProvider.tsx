/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { HomeResponse, ProfileSummary } from '../../shared/types'
import { ApiError, fetchHome, listProfiles } from '../api/client'
import { clearCache, readCache } from '../data/cache'
import { clearProfileSession, clearSession, readSession, saveSession } from '../preferences'
import { invalidateAvatarCache } from '../ui/avatarCache'

export type SessionPhase = 'loading' | 'wizard' | 'profileGate' | 'signedIn'
export type WizardStart = 'language' | 'server'

interface SessionState {
  phase: SessionPhase
  serverUrl: string | null
  deviceToken: string | null
  profileToken: string | null
  activeProfileId: string | null
  activeProfile: ProfileSummary | null
  wizardStart: WizardStart
}

export interface SessionContextValue extends Omit<SessionState, 'phase'> {
  phase: SessionPhase
  setServerUrl: (url: string) => void
  establishDevice: (serverUrl: string, deviceToken: string) => void
  storeProfileSession: (profileToken: string, profileId: string, profile: ProfileSummary) => void
  completeOnboarding: () => void
  signIn: (
    serverUrl: string,
    deviceToken: string,
    profileToken: string,
    profileId: string,
    profile: ProfileSummary,
  ) => void
  setActiveProfile: (profileToken: string, profileId: string, profile: ProfileSummary) => void
  updateProfileToken: (profileToken: string) => void
  updateActiveProfile: (profile: ProfileSummary) => void
  invalidateProfileSession: () => void
  forgetDevice: () => void
  changeServer: () => void
}

function createInitialState(): SessionState {
  const session = readSession()
  const wizardStart: WizardStart = session.serverUrl ? 'server' : 'language'
  if (!session.serverUrl) {
    return { ...session, phase: 'wizard', activeProfile: null, wizardStart: 'language' }
  }
  if (!session.deviceToken) {
    return { ...session, phase: 'wizard', activeProfile: null, wizardStart: 'server' }
  }
  return { ...session, phase: 'loading', activeProfile: null, wizardStart }
}

const SessionContext = createContext<SessionContextValue | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>(createInitialState)
  const stateRef = useRef(state)

  const commit = useCallback((patch: Partial<SessionState>, persist = true) => {
    const next = { ...stateRef.current, ...patch }
    stateRef.current = next
    if (persist) {
      saveSession({
        serverUrl: next.serverUrl,
        deviceToken: next.deviceToken,
        profileToken: next.profileToken,
        activeProfileId: next.activeProfileId,
      })
    }
    setState(next)
  }, [])

  useEffect(() => {
    const session = readSession()
    if (!session.serverUrl || !session.deviceToken) return
    let cancelled = false

    async function boot() {
      const serverUrl = session.serverUrl as string
      const deviceToken = session.deviceToken as string
      if (session.profileToken && session.activeProfileId) {
        try {
          const home = await fetchHome(serverUrl, session.profileToken)
          if (cancelled) return
          commit({
            phase: 'signedIn',
            serverUrl,
            deviceToken,
            profileToken: session.profileToken,
            activeProfileId: session.activeProfileId,
            activeProfile: home.profile,
          })
          return
        } catch (error) {
          if (cancelled) return
          if (!(error instanceof ApiError) || error.status !== 401) {
            const cachedProfile = session.activeProfileId
              ? (readCache<HomeResponse>(session.activeProfileId, 'home')?.profile ?? null)
              : null
            commit({
              phase: 'signedIn',
              serverUrl,
              deviceToken,
              profileToken: session.profileToken,
              activeProfileId: session.activeProfileId,
              activeProfile: cachedProfile,
            })
            return
          }
        }
        // Profile token was rejected: check whether the device token is still valid.
        try {
          await listProfiles(serverUrl, deviceToken)
          if (cancelled) return
          clearProfileSession()
          invalidateAvatarCache()
          commit({
            phase: 'profileGate',
            serverUrl,
            deviceToken,
            profileToken: null,
            activeProfileId: null,
            activeProfile: null,
            wizardStart: 'server',
          })
        } catch (deviceError) {
          if (cancelled) return
          if (deviceError instanceof ApiError && deviceError.status === 401) {
            clearSession()
            invalidateAvatarCache()
            commit({
              phase: 'wizard',
              serverUrl,
              deviceToken: null,
              profileToken: null,
              activeProfileId: null,
              activeProfile: null,
              wizardStart: 'server',
            })
          } else {
            commit({
              phase: 'profileGate',
              serverUrl,
              deviceToken,
              profileToken: null,
              activeProfileId: null,
              activeProfile: null,
              wizardStart: 'server',
            })
          }
        }
        return
      }

      try {
        await listProfiles(serverUrl, deviceToken)
        if (cancelled) return
        clearProfileSession()
        commit({
          phase: 'profileGate',
          serverUrl,
          deviceToken,
          profileToken: null,
          activeProfileId: null,
          activeProfile: null,
          wizardStart: 'server',
        })
      } catch (error) {
        if (cancelled) return
        if (error instanceof ApiError && error.status === 401) {
          clearSession()
          invalidateAvatarCache()
          commit({
            phase: 'wizard',
            serverUrl,
            deviceToken: null,
            profileToken: null,
            activeProfileId: null,
            activeProfile: null,
            wizardStart: 'server',
          })
        } else {
          commit({
            phase: 'profileGate',
            serverUrl,
            deviceToken,
            profileToken: null,
            activeProfileId: null,
            activeProfile: null,
            wizardStart: 'server',
          })
        }
      }
    }

    void boot()
    return () => {
      cancelled = true
    }
  }, [commit])

  const setServerUrl = useCallback(
    (url: string) => {
      commit({ serverUrl: url })
    },
    [commit],
  )

  const establishDevice = useCallback(
    (serverUrl: string, deviceToken: string) => {
      commit({
        serverUrl,
        deviceToken,
        profileToken: null,
        activeProfileId: null,
        activeProfile: null,
      })
    },
    [commit],
  )

  const storeProfileSession = useCallback(
    (profileToken: string, profileId: string, profile: ProfileSummary) => {
      commit({ profileToken, activeProfileId: profileId, activeProfile: profile })
    },
    [commit],
  )

  const completeOnboarding = useCallback(() => {
    commit({ phase: 'signedIn' })
  }, [commit])

  const signIn = useCallback(
    (
      serverUrl: string,
      deviceToken: string,
      profileToken: string,
      profileId: string,
      profile: ProfileSummary,
    ) => {
      commit({
        phase: 'signedIn',
        serverUrl,
        deviceToken,
        profileToken,
        activeProfileId: profileId,
        activeProfile: profile,
      })
    },
    [commit],
  )

  const setActiveProfile = useCallback(
    (profileToken: string, profileId: string, profile: ProfileSummary) => {
      commit({
        phase: 'signedIn',
        profileToken,
        activeProfileId: profileId,
        activeProfile: profile,
      })
    },
    [commit],
  )

  const updateProfileToken = useCallback(
    (profileToken: string) => {
      commit({ profileToken })
    },
    [commit],
  )

  const updateActiveProfile = useCallback(
    (profile: ProfileSummary) => {
      commit({ activeProfile: profile }, false)
    },
    [commit],
  )

  const invalidateProfileSession = useCallback(() => {
    clearProfileSession()
    if (stateRef.current.activeProfileId) clearCache(stateRef.current.activeProfileId)
    invalidateAvatarCache()
    commit(
      {
        phase: 'profileGate',
        profileToken: null,
        activeProfileId: null,
        activeProfile: null,
        wizardStart: 'server',
      },
      false,
    )
  }, [commit])

  const forgetDevice = useCallback(() => {
    clearSession()
    clearCache()
    invalidateAvatarCache()
    commit(
      {
        phase: 'wizard',
        deviceToken: null,
        profileToken: null,
        activeProfileId: null,
        activeProfile: null,
        wizardStart: 'language',
      },
      false,
    )
  }, [commit])

  const changeServer = useCallback(() => {
    clearSession()
    clearCache()
    invalidateAvatarCache()
    commit(
      {
        phase: 'wizard',
        deviceToken: null,
        profileToken: null,
        activeProfileId: null,
        activeProfile: null,
        wizardStart: 'server',
      },
      false,
    )
  }, [commit])

  const value = useMemo<SessionContextValue>(
    () => ({
      ...state,
      setServerUrl,
      establishDevice,
      storeProfileSession,
      completeOnboarding,
      signIn,
      setActiveProfile,
      updateProfileToken,
      updateActiveProfile,
      invalidateProfileSession,
      forgetDevice,
      changeServer,
    }),
    [
      state,
      setServerUrl,
      establishDevice,
      storeProfileSession,
      completeOnboarding,
      signIn,
      setActiveProfile,
      updateProfileToken,
      updateActiveProfile,
      invalidateProfileSession,
      forgetDevice,
      changeServer,
    ],
  )

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useSession(): SessionContextValue {
  const context = useContext(SessionContext)
  if (!context) throw new Error('useSession must be used inside SessionProvider')
  return context
}
