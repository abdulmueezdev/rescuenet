import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import { listIncidents, topology } from '../../lib/api'
import { INCIDENT_TYPE_LABELS, labelFor, shortId } from '../../lib/format'
import { sKey, useSession } from '../session/SessionContext'
import { IncidentNetworkView } from './IncidentNetworkView'

export function IdleNetwork({
  hasHistory,
  disabledCount,
  incidentId,
}: {
  hasHistory: boolean
  disabledCount?: number
  incidentId?: string
}) {
  const { session } = useSession()
  const [review, setReview] = useState(false)
  const snapshot = useQuery({ queryKey: ['topology'], queryFn: topology })
  const latest = useQuery({
    queryKey: sKey(session?.id, 'incidents', '', ''),
    queryFn: ({ signal }) => listIncidents({ limit: 50 }, signal),
    enabled: hasHistory && !incidentId,
  }).data?.items[0]
  return (
    <section className="panel stack-md idle-network" aria-label="Network summary">
      <div className="panel-head">
        <div>
          <h2>Network summary</h2>
          <p className="tabular-nums">
            {snapshot.data &&
              `${snapshot.data.nodes.length} devices · ${snapshot.data.links.length} links · `}
            {disabledCount === undefined
              ? 'Link status unavailable'
              : disabledCount === 0
                ? 'All simulated links enabled'
                : `${disabledCount} disabled in this exercise`}
          </p>
        </div>
        <Link className="btn-link" to="/network">
          Open network explorer
        </Link>
      </div>
      {hasHistory && (
        <>
          {!incidentId && latest && (
            <Link className="inline-link" to={`/incidents/${latest.id}`}>
              Last incident · {labelFor(INCIDENT_TYPE_LABELS, latest.type)} · {shortId(latest.id)}
            </Link>
          )}
          <details onToggle={(event) => setReview(event.currentTarget.open)}>
            <summary>Review network history</summary>
            {review && <IncidentNetworkView incidentId={incidentId} />}
          </details>
        </>
      )}
    </section>
  )
}
