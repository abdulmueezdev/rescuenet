import { Fragment, type ReactNode, useEffect, useState } from 'react'
import { StateNotice } from '../../components/StateNotice'
import { describeApiError } from '../../lib/api'
import { useSession } from './SessionContext'

export function SessionGate({
  heading,
  description,
  children,
}: {
  heading: string
  description: string
  children: ReactNode
}) {
  const { resetEpoch, phase, session, error, starting, ensureChecked, startSession } = useSession()
  const [seedInput, setSeedInput] = useState('')
  const [validationError, setValidationError] = useState<string | null>(null)
  const [startError, setStartError] = useState<string | null>(null)

  useEffect(() => {
    void ensureChecked()
  }, [ensureChecked])

  if (phase === 'active' && session) {
    return <Fragment key={session.id + resetEpoch}>{children}</Fragment>
  }

  async function handleStart(event: React.FormEvent) {
    event.preventDefault()
    setValidationError(null)
    setStartError(null)
    let parsedSeed: number | undefined
    const trimmed = seedInput.trim()
    if (trimmed !== '') {
      if (!/^\d+$/.test(trimmed)) {
        setValidationError('Seed must be a whole number between 0 and 2147483647.')
        return
      }
      const num = Number(trimmed)
      if (!Number.isSafeInteger(num) || num < 0 || num > 2_147_483_647) {
        setValidationError('Seed must be a whole number between 0 and 2147483647.')
        return
      }
      parsedSeed = num
    }
    try {
      await startSession(parsedSeed)
    } catch (err) {
      setStartError(describeApiError(err))
    }
  }

  if (phase === 'idle' || phase === 'checking') {
    return (
      <section className="wrap py-8">
        <StateNotice
          kind="loading"
          title="Checking demo session"
          message="Verifying whether an isolated browser simulation session is already active."
        />
      </section>
    )
  }

  if (phase === 'unavailable') {
    return (
      <section className="wrap py-8">
        <StateNotice
          kind="error"
          title="Simulation database unavailable"
          message={
            error?.message ??
            'The simulation API cannot reach PostgreSQL right now. Saved network topology remains readable on the Network page.'
          }
          requestId={error?.requestId}
          action={
            <div className="flex flex-wrap gap-2">
              <button type="button" className="primary" onClick={() => void ensureChecked()}>
                Retry connection
              </button>
            </div>
          }
        />
      </section>
    )
  }

  const expired = phase === 'expired'
  return (
    <section className="wrap py-8">
      <div className="panel session-start-panel">
        <div className="stack-md">
          <h2>{expired ? 'Demo session expired' : heading}</h2>
          <p className="text-pretty">
            {expired
              ? 'Your isolated demo session expired or could not be found (HTTP 401). Pending edits were stopped. Start a fresh session to continue.'
              : description}
          </p>
          {startError && (
            <StateNotice kind="error" title="Could not start session" message={startError} />
          )}
          <form onSubmit={(e) => void handleStart(e)} className="session-start-form" noValidate>
            <details className="fact-disclosure" open={validationError ? true : undefined}>
              <summary>Advanced</summary>
              <div className="field">
                <label htmlFor="session-seed">Optional scenario seed (0 to 2147483647)</label>
                <input
                  id="session-seed"
                  type="text"
                  inputMode="numeric"
                  value={seedInput}
                  onChange={(e) => setSeedInput(e.target.value)}
                  placeholder="Leave blank for random seed"
                  aria-invalid={Boolean(validationError)}
                  aria-describedby={validationError ? 'session-seed-err' : undefined}
                />
                {validationError && (
                  <p id="session-seed-err" className="field-error" role="alert">
                    {validationError}
                  </p>
                )}
              </div>
            </details>
            <button type="submit" className="pill primary" disabled={starting}>
              {starting
                ? 'Starting session…'
                : expired
                  ? 'Start new demo session'
                  : 'Start demo session'}
            </button>
          </form>
        </div>
      </div>
    </section>
  )
}
