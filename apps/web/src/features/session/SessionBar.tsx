import { useState } from 'react'
import { formatSimTime } from '../../lib/format'
import { ClockControls } from '../simulation/ClockControls'
import { ResetSessionDialog } from './ResetSessionDialog'
import { useSession } from './SessionContext'

export function SessionBar({ onResetComplete }: { onResetComplete?: () => void }) {
  const { session, resetting, commandBusy, stale, invalidateSessionData } = useSession()
  const [resetOpen, setResetOpen] = useState(false)

  if (!session) return null

  return (
    <div className="session-bar tabular-nums">
      {stale && (
        <div role="alert" className="state-notice state-warning">
          <strong>{stale}</strong>{' '}
          <button type="button" onClick={() => void invalidateSessionData()}>
            Retry refresh
          </button>
        </div>
      )}
      <div className="session-facts">
        {commandBusy && <span role="status">Updating session…</span>}
        <span>
          <strong>Simulated time:</strong> {formatSimTime(session.sim_time_s)}
        </span>
        <span>
          <strong>Topology rev:</strong> {session.topology_revision}
        </span>
        <details>
          <summary>Session details</summary>
          <p>
            Session {session.id} · Seed {session.seed} · Version {session.version}
          </p>
          <p>
            Only the + buttons advance simulation time. Event records also include real UTC
            timestamps.
          </p>
        </details>
      </div>
      <div className="session-actions">
        <ClockControls />
        <button
          type="button"
          className="btn-sm"
          disabled={resetting || commandBusy}
          onClick={() => setResetOpen(true)}
        >
          Reset session
        </button>
      </div>
      <ResetSessionDialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        onResetComplete={onResetComplete}
      />
    </div>
  )
}
