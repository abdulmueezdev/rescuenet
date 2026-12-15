import { useState } from 'react'
import { ApiError, advanceSimulation, describeApiError } from '../../lib/api'
import { useSession } from '../session/SessionContext'

const STEP_OPTIONS = [5, 15, 30, 60] as const

export function ClockControls() {
  const { session, acquireKey, settleKey, handleAuthError, invalidateSessionData, syncSession } =
    useSession()
  const [pendingSeconds, setPendingSeconds] = useState<number | null>(null)
  const [stepError, setStepError] = useState<string | null>(null)

  if (!session) return null

  async function handleStep(seconds: number) {
    if (!session || pendingSeconds !== null) return
    setStepError(null)
    setPendingSeconds(seconds)
    const body = { expected_version: session.version, seconds }
    const slot = 'simulation:step'
    const { key } = acquireKey(slot, body)
    try {
      await advanceSimulation(session.version, seconds, session.csrf_token, key)
      settleKey(slot)
      await invalidateSessionData(true)
    } catch (err) {
      if (handleAuthError(err)) return
      settleKey(slot)
      if (err instanceof ApiError && err.code === 'stale_version') {
        await syncSession().catch(() => {})
        setStepError('Session version changed. Latest session loaded; click again to step.')
      } else {
        setStepError(describeApiError(err))
      }
    } finally {
      setPendingSeconds(null)
    }
  }

  return (
    <div className="clock-controls">
      <fieldset className="clock-buttons">
        <legend className="sr-only">Advance simulated clock</legend>
        {STEP_OPTIONS.map((seconds) => (
          <button
            key={seconds}
            type="button"
            className="btn-sm"
            disabled={pendingSeconds !== null}
            onClick={() => void handleStep(seconds)}
          >
            {pendingSeconds === seconds ? `+${seconds}s…` : `+${seconds}s`}
          </button>
        ))}
      </fieldset>
      {stepError && (
        <p className="field-error" role="alert">
          {stepError}
        </p>
      )}
    </div>
  )
}
