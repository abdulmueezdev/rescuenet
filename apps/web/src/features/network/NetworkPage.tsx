import { useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'
import { usePageMeta } from '../../app/usePageMeta'
import { StateNotice } from '../../components/StateNotice'
import { describeApiError, getTopologyState, listDepartments, topology } from '../../lib/api'
import { DepartmentInventory } from '../departments/DepartmentInventory'
import { DepartmentStatusList } from '../departments/DepartmentStatusList'
import { SessionBar } from '../session/SessionBar'
import { sKey, useSession } from '../session/SessionContext'
import { SessionGate } from '../session/SessionGate'
import { LinkControls } from './LinkControls'
import { RouteTracePanel } from './RouteTracePanel'

function OperationalNetworkSection() {
  const { session, handleAuthError } = useSession()
  const sid = session?.id

  const snapshotQuery = useQuery({
    queryKey: ['topology'],
    queryFn: topology,
  })

  const stateQuery = useQuery({
    queryKey: sKey(sid, 'topology-state'),
    queryFn: ({ signal }) => getTopologyState(signal),
    enabled: Boolean(sid),
  })

  const departmentsQuery = useQuery({
    queryKey: sKey(sid, 'departments'),
    queryFn: ({ signal }) => listDepartments(signal),
    enabled: Boolean(sid),
  })

  useEffect(() => {
    for (const err of [stateQuery.error, departmentsQuery.error]) {
      if (err) handleAuthError(err)
    }
  }, [stateQuery.error, departmentsQuery.error, handleAuthError])

  return (
    <div className="wrap pt-8 stack-lg">
      {snapshotQuery.isError && (
        <StateNotice
          kind="error"
          title="Diagram unavailable"
          message={describeApiError(snapshotQuery.error)}
          action={
            <button type="button" onClick={() => void snapshotQuery.refetch()}>
              Retry diagram
            </button>
          }
        />
      )}
      {snapshotQuery.data && stateQuery.data && (
        <RouteTracePanel
          snapshot={snapshotQuery.data}
          state={stateQuery.data}
          unavailable={stateQuery.isError}
          linkControls={<LinkControls topologyState={stateQuery.data} />}
        />
      )}
      {stateQuery.isPending ? (
        <StateNotice
          kind="loading"
          title="Loading session network overlay"
          message="Fetching disabled links and topology revision."
        />
      ) : stateQuery.isError ? (
        <StateNotice
          kind="error"
          title="Could not load topology state"
          message={describeApiError(stateQuery.error)}
          action={
            <button type="button" onClick={() => void stateQuery.refetch()}>
              Retry
            </button>
          }
        />
      ) : null}

      {departmentsQuery.data && (
        <section className="panel stack-md" aria-labelledby="network-dept-reach-heading">
          <div>
            <h2 id="network-dept-reach-heading">Current department reachability</h2>
            <p className="meta-line">
              Derived directly from the educational OSPF and trunk model for HTTP to department
              operations endpoints.
            </p>
          </div>
          <DepartmentStatusList departments={departmentsQuery.data} />
        </section>
      )}
    </div>
  )
}

export function NetworkPage() {
  const { ensureChecked } = useSession()
  usePageMeta(
    'Network',
    'Inspect the saved RescueNet Packet Tracer topology, toggle session link failures, and run modeled route traces.',
  )

  useEffect(() => {
    void ensureChecked()
  }, [ensureChecked])

  return (
    <>
      <section className="intro wrap">
        <h1 className="text-balance">Network</h1>
        <p className="text-pretty">
          Inspect the saved Packet Tracer snapshot and test session-isolated link failures and
          modeled OSPF failover paths.
        </p>
        <SessionBar />
      </section>
      <div className="paper">
        <SessionGate
          heading="Start a demo session for live link controls"
          description="Operational failure toggles and route traces run against your isolated PostgreSQL session overlay without modifying the saved topology snapshot."
        >
          <OperationalNetworkSection />
        </SessionGate>
        <DepartmentInventory showInventory />
      </div>
    </>
  )
}
