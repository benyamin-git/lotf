import { useCallback, useEffect, useState } from 'react'
import { ApiError, fetchPeople } from '../../api/client'
import { useSession } from '../../app/SessionProvider'
import type { TranslationKey } from '../../i18n'
import { apiErrorKey } from '../../lib/errors'
import type { PeopleMember } from '../../../shared/types'

export interface ActiveMembersState {
  members: PeopleMember[] | null
  errorKey: TranslationKey | null
  reload: () => void
}

export function useActiveMembers(serverUrl: string, profileToken: string): ActiveMembersState {
  const { invalidateProfileSession } = useSession()
  const [members, setMembers] = useState<PeopleMember[] | null>(null)
  const [errorKey, setErrorKey] = useState<TranslationKey | null>(null)
  const [nonce, setNonce] = useState(0)

  useEffect(() => {
    let cancelled = false
    void (async () => {
      setMembers(null)
      setErrorKey(null)
      try {
        const result = await fetchPeople(serverUrl, profileToken)
        if (!cancelled) setMembers(result.members)
      } catch (error) {
        if (cancelled) return
        if (error instanceof ApiError && error.status === 401 && error.code === 'UNAUTHORIZED') {
          invalidateProfileSession()
          return
        }
        setErrorKey(apiErrorKey(error))
      }
    })()
    return () => {
      cancelled = true
    }
  }, [invalidateProfileSession, nonce, profileToken, serverUrl])

  const reload = useCallback(() => setNonce((value) => value + 1), [])
  return { members, errorKey, reload }
}
