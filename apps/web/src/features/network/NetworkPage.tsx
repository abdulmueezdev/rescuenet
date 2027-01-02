import { useQuery } from '@tanstack/react-query'
import { useEffect } from 'react'
import { useSearchParams } from 'react-router'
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

function OperationalNetworkSection({ repairIncident }: { repairIncident?: string }) {
  const [params] = useSearchParams()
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

  const explorer = snapshotQuery.data && stateQuery.data && (
    <RouteTracePanel
      snapshot={snapshotQuery.data}
      state={stateQuery.data}
      unavailable={stateQuery.isError}
      linkControls={
        repairIncident ? null : (
          <LinkControls topologyState={stateQuery.data} departments={departmentsQuery.data} />
        )
      }
    />
  )
  return (
    <div className="wrap pt-3 stack-lg">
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
      {repairIncident && stateQuery.data && (
        <LinkControls
          topologyState={stateQuery.data}
          repairIncident={repairIncident}
          priorityLinkIds={params.getAll('focus')}
        />
      )}
      {repairIncident ? (
        <details className="fact-disclosure">
          <summary>Explore the map and trace a route</summary>
          {explorer}
        </details>
      ) : (
        explorer
      )}
      <SessionBar />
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
  const [params] = useSearchParams()
  const incident = params.get('incident')
  const repairIncident =
    params.get('panel') === 'repair' &&
    incident &&
    /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(incident)
      ? incident
      : undefined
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
      <section className="intro wrap network-intro">
        <h1 className="text-balance">Network</h1>
        <p className="text-pretty">
          {repairIncident
            ? 'Repair the simulated cables for your incident.'
            : 'Trace a route, then press Play to watch a simulated packet.'}
        </p>
      </section>
      <div className="paper">
        <SessionGate
          heading="Start a demo session for live link controls"
          description="Test a link failure in your own session. The saved network stays unchanged."
        >
          <OperationalNetworkSection repairIncident={repairIncident} />
        </SessionGate>
        <DepartmentInventory showInventory />
      </div>
    </>
  )
}
