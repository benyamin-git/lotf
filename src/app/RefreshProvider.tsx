/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef } from 'react'
import type { ReactNode } from 'react'

export type RefreshHandler = () => void | Promise<void>

interface RefreshContextValue {
  registerRefresh: (handler: RefreshHandler | null) => void
  refresh: () => Promise<void>
}

const RefreshContext = createContext<RefreshContextValue | null>(null)

export function RefreshProvider({ children }: { children: ReactNode }) {
  const handlerRef = useRef<RefreshHandler | null>(null)
  const registerRefresh = useCallback((handler: RefreshHandler | null) => {
    handlerRef.current = handler
  }, [])
  const refresh = useCallback(async () => {
    await handlerRef.current?.()
  }, [])
  const value = useMemo(() => ({ registerRefresh, refresh }), [refresh, registerRefresh])
  return <RefreshContext.Provider value={value}>{children}</RefreshContext.Provider>
}

export function useRefreshControl(): RefreshContextValue {
  const context = useContext(RefreshContext)
  if (!context) throw new Error('useRefreshControl must be used inside RefreshProvider')
  return context
}

export function useRegisterRefresh(handler: RefreshHandler): void {
  const { registerRefresh } = useRefreshControl()
  useEffect(() => {
    registerRefresh(handler)
    return () => registerRefresh(null)
  }, [handler, registerRefresh])
}
