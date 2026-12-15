import { useQueryClient } from '@tanstack/react-query'
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from 'react'
import {
  ApiError,
  IdempotencyLedger,
  type ResetResult,
  type Session,
  currentSession,
  resetSession as apiResetSession,
  startSession as apiStartSession,
} from '../../lib/api'

export type SessionPhase = 'idle' | 'checking' | 'active' | 'none' | 'expired' | 'unavailable'

export function sKey(sessionId: string | undefined, ...parts: unknown[]) {
  return ['s', sessionId ?? 'none', ...parts] as const
}

interface SessionContextValue {
  phase: SessionPhase
  session: Session | null
  error: ApiError | null
  starting: boolean
  resetting: boolean
  ledger: IdempotencyLedger
  ensureChecked: () => Promise<Session | null>
  startSession: (seed?: number) => Promise<Session>
  syncSession: () => Promise<Session | null>
  invalidateSessionData: (sync?: boolean) => Promise<void>
  resetCurrentSession: () => Promise<ResetResult>
  handleAuthError: (err: unknown) => boolean
  acquireKey: (slot: string, body: unknown) => { key: string; reused: boolean }
  settleKey: (slot: string) => void
}

const SessionContext = createContext<SessionContextValue | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [phase, setPhase] = useState<SessionPhase>('idle')
  const [session, setSession] = useState<Session | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [starting, setStarting] = useState(false)
  const [resetting, setResetting] = useState(false)

  const ledgerRef = useRef(new IdempotencyLedger())
  const hadSessionRef = useRef(false)
  const sessionRef = useRef<Session | null>(null)
  const checkPromiseRef = useRef<Promise<Session | null> | null>(null)
  const startPromiseRef = useRef<Promise<Session> | null>(null)

  const clearSessionArtifacts = useCallback(() => {
    ledgerRef.current.clearAll()
    queryClient.removeQueries({ queryKey: ['s'] })
  }, [queryClient])

  const activateSession = useCallback(
    (next: Session) => {
      if (sessionRef.current && sessionRef.current.id !== next.id) {
        clearSessionArtifacts()
      }
      sessionRef.current = next
      hadSessionRef.current = true
      setSession(next)
      setError(null)
      setPhase('active')
    },
    [clearSessionArtifacts],
  )

  const handleAuthError = useCallback(
    (err: unknown): boolean => {
      if (err instanceof ApiError && err.status === 401) {
        sessionRef.current = null
        setSession(null)
        setError(err)
        clearSessionArtifacts()
        setPhase(hadSessionRef.current ? 'expired' : 'none')
        return true
      }
      return false
    },
    [clearSessionArtifacts],
  )

  const syncSession = useCallback(async (): Promise<Session | null> => {
    try {
      const fresh = await currentSession()
      activateSession(fresh)
      return fresh
    } catch (err) {
      if (handleAuthError(err)) return null
      const apiErr =
        err instanceof ApiError
          ? err
          : new ApiError({ message: 'Unable to check current session.' })
      setError(apiErr)
      if (!sessionRef.current) setPhase('unavailable')
      throw apiErr
    }
  }, [activateSession, handleAuthError])

  const ensureChecked = useCallback(async (): Promise<Session | null> => {
    if (sessionRef.current && phase === 'active') return sessionRef.current
    if (checkPromiseRef.current) return checkPromiseRef.current

    setPhase((prev) => (prev === 'idle' ? 'checking' : prev))
    const pending = (async () => {
      try {
        const current = await currentSession()
        activateSession(current)
        return current
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          sessionRef.current = null
          setSession(null)
          setError(null)
          setPhase(hadSessionRef.current ? 'expired' : 'none')
          return null
        }
        const apiErr =
          err instanceof ApiError
            ? err
            : new ApiError({ message: 'Database or session service is unavailable.' })
        setError(apiErr)
        setPhase('unavailable')
        return null
      } finally {
        checkPromiseRef.current = null
      }
    })()

    checkPromiseRef.current = pending
    return pending
  }, [activateSession, phase])

  const startSession = useCallback(
    async (seed?: number): Promise<Session> => {
      if (startPromiseRef.current) return startPromiseRef.current
      setStarting(true)
      setError(null)

      const body = seed !== undefined ? { seed } : {}
      const slot = 'session:start'
      const { key } = ledgerRef.current.acquire(slot, body)

      const pending = (async () => {
        try {
          const created = await apiStartSession(key, seed)
          ledgerRef.current.settle(slot)
          clearSessionArtifacts()
          activateSession(created)
          return created
        } catch (err) {
          if (err instanceof ApiError && err.code === 'session_exists') {
            ledgerRef.current.settle(slot)
            const recovered = await currentSession()
            clearSessionArtifacts()
            activateSession(recovered)
            return recovered
          }
          if (err instanceof ApiError && err.isUncertain()) {
            // Reconcile lost creation response before risking duplicate sessions.
            try {
              const recovered = await currentSession()
              ledgerRef.current.settle(slot)
              clearSessionArtifacts()
              activateSession(recovered)
              return recovered
            } catch {
              // Keep pending key on genuine failure so user retry replays safely.
            }
          } else {
            ledgerRef.current.settle(slot)
          }
          const apiErr =
            err instanceof ApiError
              ? err
              : new ApiError({ message: 'Could not start demo session.' })
          setError(apiErr)
          throw apiErr
        } finally {
          setStarting(false)
          startPromiseRef.current = null
        }
      })()

      startPromiseRef.current = pending
      return pending
    },
    [activateSession, clearSessionArtifacts],
  )

  const invalidateSessionData = useCallback(
    async (sync = true) => {
      const sid = sessionRef.current?.id
      if (sid) {
        await queryClient.invalidateQueries({ queryKey: ['s', sid] })
      }
      if (sync && sessionRef.current) {
        await syncSession()
      }
    },
    [queryClient, syncSession],
  )

  const resetCurrentSession = useCallback(async (): Promise<ResetResult> => {
    const active = sessionRef.current
    if (!active) {
      throw new ApiError({ status: 401, code: 'unauthorized', message: 'No active session.' })
    }
    setResetting(true)
    const slot = 'session:reset'
    const { key } = ledgerRef.current.acquire(slot, { expected_version: active.version })
    try {
      const result = await apiResetSession(active.version, active.csrf_token, key)
      ledgerRef.current.clearAll()
      const merged: Session = { ...result, csrf_token: active.csrf_token }
      sessionRef.current = merged
      setSession(merged)
      queryClient.removeQueries({ queryKey: ['s', active.id] })
      await syncSession()
      return result
    } catch (err) {
      ledgerRef.current.settle(slot)
      if (!handleAuthError(err) && err instanceof ApiError && err.code === 'stale_version') {
        await syncSession().catch(() => {})
      }
      throw err
    } finally {
      setResetting(false)
    }
  }, [handleAuthError, queryClient, syncSession])

  const acquireKey = useCallback(
    (slot: string, body: unknown) => ledgerRef.current.acquire(slot, body),
    [],
  )
  const settleKey = useCallback((slot: string) => ledgerRef.current.settle(slot), [])

  const value = useMemo<SessionContextValue>(
    () => ({
      phase,
      session,
      error,
      starting,
      resetting,
      ledger: ledgerRef.current,
      ensureChecked,
      startSession,
      syncSession,
      invalidateSessionData,
      resetCurrentSession,
      handleAuthError,
      acquireKey,
      settleKey,
    }),
    [
      phase,
      session,
      error,
      starting,
      resetting,
      ensureChecked,
      startSession,
      syncSession,
      invalidateSessionData,
      resetCurrentSession,
      handleAuthError,
      acquireKey,
      settleKey,
    ],
  )

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useSession() {
  const ctx = useContext(SessionContext)
  if (!ctx) throw new Error('useSession must be used inside SessionProvider')
  return ctx
}
