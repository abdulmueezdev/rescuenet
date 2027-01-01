import { useQueryClient } from '@tanstack/react-query'
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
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

import { ModalDialog } from '../../components/ModalDialog'

type Command = <T>(slot: string, body: unknown, send: (key: string) => Promise<T>) => Promise<T>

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
  commandBusy: boolean
  resetEpoch: number
  stale: string | null
  command: Command
  ensureChecked: () => Promise<Session | null>
  startSession: (seed?: number) => Promise<Session>
  syncSession: () => Promise<Session | null>
  invalidateSessionData: (sync?: boolean) => Promise<void>
  resetCurrentSession: () => Promise<ResetResult>
  handleAuthError: (err: unknown) => boolean
}

const SessionContext = createContext<SessionContextValue | null>(null)

export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [phase, setPhase] = useState<SessionPhase>('idle')
  const [session, setSession] = useState<Session | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [starting, setStarting] = useState(false)
  const [resetting, setResetting] = useState(false)
  const [commandBusy, setCommandBusy] = useState(false)

  const [resetEpoch, setResetEpoch] = useState(0)
  const [stale, setStale] = useState<string | null>(null)
  const [uncertain, setUncertain] = useState<{ resolve: (retry: boolean) => void } | null>(null)
  const busy = useRef(false)
  const ledgerRef = useRef(new IdempotencyLedger())
  const hadSessionRef = useRef(false)
  const sessionRef = useRef<Session | null>(null)
  const checkPromiseRef = useRef<Promise<Session | null> | null>(null)
  const startPromiseRef = useRef<Promise<Session> | null>(null)

  const clearSessionArtifacts = useCallback(() => {
    ledgerRef.current.clearAll()
    setStale(null)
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
    async (sync = true, confirmed = false) => {
      const sid = sessionRef.current?.id
      if (!sid) return
      const reads = await Promise.allSettled([
        queryClient.invalidateQueries({ queryKey: ['s', sid] }, { throwOnError: true }),
        sync ? syncSession() : null,
      ])
      if (sessionRef.current?.id !== sid) return
      const failed = reads.some((read) => read.status === 'rejected')
      setStale(
        failed
          ? confirmed
            ? 'Command confirmed. Data may be stale.'
            : 'Refresh failed. Data may be stale.'
          : null,
      )
    },
    [queryClient, syncSession],
  )

  useEffect(() => {
    if (!session?.id) return
    const refresh = () => {
      if (!document.hidden && !busy.current) void invalidateSessionData()
    }
    const channel =
      typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('rescuenet-overlay') : null
    if (channel)
      channel.onmessage = (event) => {
        if (event.data === 'reset') {
          clearSessionArtifacts()
          setResetEpoch((value) => value + 1)
        }
        refresh()
      }
    document.addEventListener('visibilitychange', refresh)
    return () => {
      channel?.close()
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [session?.id, invalidateSessionData, clearSessionArtifacts])

  const command: Command = useCallback(
    async <T,>(slot: string, body: unknown, send: (key: string) => Promise<T>) => {
      const active = sessionRef.current
      if (!active || busy.current) throw new Error('Wait for the current command to finish.')
      busy.current = true
      setCommandBusy(true)
      const ledger = ledgerRef.current
      try {
        const { key } = ledger.acquire(slot, body)
        let result: T
        for (;;) {
          try {
            result = await send(key)
            break
          } catch (err) {
            if (!(err instanceof ApiError && err.isUncertain())) {
              ledger.settle(slot)
              throw err
            }
            // The closure owns the original body, including preconditions even if a read advances.
            const retry = await new Promise<boolean>((resolve) => setUncertain({ resolve }))
            setUncertain(null)
            if (!retry || sessionRef.current?.id !== active.id) {
              await invalidateSessionData()
              throw new ApiError({
                kind: 'network',
                message:
                  'Outcome still uncertain. Check current data before starting a new command.',
              })
            }
          }
        }
        ledger.settle(slot)
        if (sessionRef.current?.id === active.id) {
          if (
            (slot === 'session:reset' || slot.startsWith('topology:')) &&
            typeof BroadcastChannel !== 'undefined'
          ) {
            const channel = new BroadcastChannel('rescuenet-overlay')
            channel.postMessage(slot === 'session:reset' ? 'reset' : 'links')
            channel.close()
          }
          if (slot === 'session:reset') {
            ledger.clearAll()
            queryClient.removeQueries({ queryKey: ['s', active.id] })
            setResetEpoch((value) => value + 1)
          }
          await invalidateSessionData(true, true)
        }
        return result
      } finally {
        busy.current = false
        setCommandBusy(false)
      }
    },
    [invalidateSessionData, queryClient],
  )

  const resetCurrentSession = useCallback(async (): Promise<ResetResult> => {
    const active = sessionRef.current
    if (!active) throw new Error('No active session.')
    setResetting(true)
    try {
      return await command('session:reset', { expected_version: active.version }, (key) =>
        apiResetSession(active.version, active.csrf_token, key),
      )
    } catch (err) {
      if (!handleAuthError(err) && err instanceof ApiError && err.code === 'stale_version') {
        await invalidateSessionData()
      }
      throw err
    } finally {
      setResetting(false)
    }
  }, [command, handleAuthError, invalidateSessionData])

  const value = useMemo<SessionContextValue>(
    () => ({
      phase,
      session,
      error,
      starting,
      resetting,
      commandBusy,
      ensureChecked,
      startSession,
      syncSession,
      invalidateSessionData,
      resetCurrentSession,
      handleAuthError,
      resetEpoch,
      stale,
      command,
    }),
    [
      phase,
      session,
      error,
      starting,
      resetting,
      commandBusy,
      ensureChecked,
      startSession,
      syncSession,
      invalidateSessionData,
      resetCurrentSession,
      handleAuthError,
      resetEpoch,
      stale,
      command,
    ],
  )

  return (
    <SessionContext.Provider value={value}>
      {children}
      {uncertain && (
        <ModalDialog
          open
          title="Command timed out or lost connection"
          role="alertdialog"
          onClose={() => uncertain.resolve(false)}
        >
          <p>
            The outcome is uncertain. The server may have saved this change. Retry with the original
            request to check without applying it twice.
          </p>
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={() => uncertain.resolve(false)}>
              Refresh state
            </button>
            <button type="button" className="primary" onClick={() => uncertain.resolve(true)}>
              Retry same request
            </button>
          </div>
        </ModalDialog>
      )}
    </SessionContext.Provider>
  )
}

export function useSession() {
  const ctx = useContext(SessionContext)
  if (!ctx) throw new Error('useSession must be used inside SessionProvider')
  return ctx
}
