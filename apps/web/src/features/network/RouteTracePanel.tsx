import { useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { StateNotice } from '../../components/StateNotice'
import { StatusBadge, toneForStatus } from '../../components/StatusBadge'
import {
  type Snapshot,
  type TopologyState,
  type TraceMode,
  type TraceProtocol,
  type TraceResult,
  describeApiError,
  routedEndpoints,
  traceNetwork,
} from '../../lib/api'
import { STATUS_LABELS, labelFor } from '../../lib/format'
import { Player } from '../labs/Player'
import { historical, routeWalkthrough } from '../labs/model'
import { Explorer } from './Explorer'
import { useSession } from '../session/SessionContext'

const PROTOCOL_OPTIONS: readonly { value: TraceProtocol; label: string; modes: TraceMode[] }[] = [
  { value: 'icmp', label: 'ICMP (reachability proxy)', modes: ['echo'] },
  { value: 'http', label: 'HTTP (TCP 80)', modes: ['tcp'] },
  { value: 'dns', label: 'DNS (port 53)', modes: ['udp', 'tcp'] },
  { value: 'ftp', label: 'FTP (ports 21 / 20)', modes: ['control', 'active_data', 'passive_data'] },
  { value: 'smtp', label: 'SMTP (TCP 25)', modes: ['tcp'] },
  { value: 'pop3', label: 'POP3 (TCP 110)', modes: ['tcp'] },
  { value: 'other_ip', label: 'Other IP (TCP/UDP 443)', modes: ['tcp', 'udp'] },
]

export function RouteTracePanel({
  snapshot,
  state,
  unavailable,
  linkControls,
}: {
  snapshot: Snapshot
  state: TopologyState
  unavailable: boolean
  linkControls: ReactNode
}) {
  const { session, handleAuthError, invalidateSessionData, stale } = useSession()
  const endpoints = useMemo(() => (snapshot ? routedEndpoints(snapshot) : []), [snapshot])
  const [sourceId, setSourceId] = useState('HTTP')
  const [destinationId, setDestinationId] = useState('HOp1')
  const [protocol, setProtocol] = useState<TraceProtocol>('icmp')
  const [mode, setMode] = useState<TraceMode>('echo')
  const [tracing, setTracing] = useState(false)
  const [traceError, setTraceError] = useState<string | null>(null)
  const [result, setResult] = useState<TraceResult | null>(null)

  const [run, setRun] = useState(0)
  const output = useRef<HTMLElement>(null)
  useEffect(() => {
    if (!run) return
    output.current?.focus({ preventScroll: true })
    output.current?.scrollIntoView({ block: 'start' })
  }, [run])
  const previous =
    !!result &&
    historical(
      result,
      state.topology_revision,
      state.model_provenance.snapshot_sha256,
      unavailable ||
        !!stale ||
        result.source_id !== sourceId ||
        result.destination_id !== destinationId ||
        result.protocol !== protocol ||
        result.mode !== mode,
    )
  const playback = useMemo(() => (result ? routeWalkthrough(result) : null), [result])

  const currentProtocol =
    PROTOCOL_OPTIONS.find((item) => item.value === protocol) ?? PROTOCOL_OPTIONS[0]

  async function handleTrace(event?: React.FormEvent) {
    event?.preventDefault()
    if (!session || tracing) return
    setTraceError(null)
    if (sourceId === destinationId) {
      setTraceError('Select a different source and destination endpoint.')
      return
    }
    setTracing(true)
    try {
      const data = await traceNetwork(
        { source_id: sourceId, destination_id: destinationId, protocol, mode },
        session.csrf_token,
      )
      if (stale || unavailable || data.topology_revision !== state.topology_revision)
        await invalidateSessionData()
      setRun((x) => x + 1)
      setResult(data)
    } catch (err) {
      if (handleAuthError(err)) return
      setTraceError(describeApiError(err))
    } finally {
      setTracing(false)
    }
  }

  return (
    <div className="network-workspace">
      <form onSubmit={(e) => void handleTrace(e)} className="trace-form" noValidate>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="trace-source">Source endpoint</label>
            <select
              id="trace-source"
              value={sourceId}
              onChange={(e) => setSourceId(e.target.value)}
            >
              {endpoints.length > 0 ? (
                endpoints.map((ep) => (
                  <option key={ep.id} value={ep.id}>
                    {ep.id} ({ep.type})
                  </option>
                ))
              ) : (
                <option value="HTTP">HTTP</option>
              )}
            </select>
          </div>

          <div className="field">
            <label htmlFor="trace-destination">Destination endpoint</label>
            <select
              id="trace-destination"
              value={destinationId}
              onChange={(e) => setDestinationId(e.target.value)}
            >
              {endpoints.length > 0 ? (
                endpoints.map((ep) => (
                  <option key={ep.id} value={ep.id}>
                    {ep.id} ({ep.type})
                  </option>
                ))
              ) : (
                <option value="HOp1">HOp1</option>
              )}
            </select>
          </div>

          <div className="field">
            <label htmlFor="trace-protocol">Protocol</label>
            <select
              id="trace-protocol"
              value={protocol}
              onChange={(e) => {
                const nextProto = e.target.value as TraceProtocol
                setProtocol(nextProto)
                const found = PROTOCOL_OPTIONS.find((item) => item.value === nextProto)
                if (found) setMode(found.modes[0])
              }}
            >
              {PROTOCOL_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="trace-mode">Mode</label>
            <select
              id="trace-mode"
              value={mode}
              onChange={(e) => setMode(e.target.value as TraceMode)}
            >
              {currentProtocol.modes.map((m) => (
                <option key={m} value={m}>
                  {m.replaceAll('_', ' ')}
                </option>
              ))}
            </select>
          </div>
        </div>

        <button type="submit" className={linkControls ? 'pill primary' : 'pill'} disabled={tracing}>
          {tracing ? 'Tracing route…' : 'Trace modeled route'}
        </button>
      </form>

      {traceError && <StateNotice kind="error" title="Trace error" message={traceError} />}

      {result && (
        <section
          ref={output}
          tabIndex={-1}
          className="trace-box stack-sm"
          aria-label="Modeled trace result"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong>
              {previous ? 'Historical · ' : ''}
              {result.source_id} to {result.destination_id} ({result.protocol.toUpperCase()} /{' '}
              {result.mode})
            </strong>
            <div className="flex flex-wrap gap-2">
              {result.uses_backup && <StatusBadge label="Backup path" tone="warn" glyph="route" />}
              <StatusBadge
                label={labelFor(STATUS_LABELS, result.outcome)}
                tone={toneForStatus(result.outcome).tone}
                glyph={toneForStatus(result.outcome).glyph}
              />
            </div>
          </div>

          <p className="meta-line">
            {previous
              ? 'Recalculate to use the current settings.'
              : result.outcome === 'permitted'
                ? 'Choose Play to follow each hop.'
                : 'Step through the decision to see where the route stops.'}{' '}
            Class {result.path_class} · Cost{' '}
            {result.route_cost !== null ? result.route_cost : 'Unreachable'} · Revision{' '}
            {result.topology_revision}
          </p>

          {result.unreachable_reason && <p className="field-error">{playback?.summary}</p>}

          <details key={run}>
            <summary>Route details and access rules</summary>
            {result.unreachable_reason && <p>{result.unreachable_reason}</p>}
            <p>
              Mechanism · {result.routing_mechanism.replaceAll('_', ' ')} · Observed cost{' '}
              {result.cost_breakdown.observed_config_cost} · Illustrative cost{' '}
              {result.cost_breakdown.illustrative_model_cost}
            </p>
            {result.logical_route.length > 0 && (
              <p className="trace-path">
                <strong>Logical path:</strong> {result.logical_route.join(' -> ')}
              </p>
            )}

            {result.physical_links.length > 0 && (
              <div className="link-chip-row">
                <strong>Physical links:</strong>
                {result.physical_links.map((lid, hop) => {
                  const isBackupLink = lid === 'link-33' || lid === 'link-34'
                  return (
                    <span
                      key={`${result.physical_nodes[hop]}-${lid}`}
                      className={isBackupLink ? 'link-chip backup' : 'link-chip'}
                    >
                      {lid}
                    </span>
                  )
                })}
              </div>
            )}

            <p className="text-pretty">
              <strong>
                ACL ({result.acl.acl_name} {result.acl.direction}):
              </strong>{' '}
              {result.acl.decision} · {result.acl.reason}
            </p>

            <ol className="trace-steps">
              {result.steps.map((step) => (
                <li key={step.id}>
                  <strong>{step.title}:</strong> {step.explanation}
                </li>
              ))}
            </ol>
          </details>
        </section>
      )}

      {result && playback && (
        <Player
          key={run}
          network
          trace={playback}
          snapshot={snapshot}
          historical={previous}
          parameters={`${result.source_id} → ${result.destination_id} · ${result.protocol} / ${result.mode}`}
          recalculate={() => void handleTrace()}
        />
      )}
      <Explorer
        snapshot={snapshot}
        state={state}
        logical={!previous && result ? result.logical_route : []}
        route={!previous && result ? result.physical_links : []}
      />
      <div className="network-operation-grid">
        <section className="panel stack-md tabular-nums" aria-labelledby="trace-heading">
          <div>
            <h2 id="trace-heading">Modeled route and ACL inspector</h2>
            <p className="meta-line">
              Try HTTP to HOp1 with ICMP. Disable the Hospital uplink (link-26), then trace again.
              If the backup is available, the route through Police costs 101 instead of 1. Restore
              the link when finished.
            </p>
            <p>
              Lower cost wins. A route can still be blocked by an access rule. Only the 27 routed
              endpoints can send or receive this test.
            </p>
            <a href="#trace-source" className="inline-link">
              Choose endpoints and trace
            </a>
          </div>
        </section>
        {linkControls}
      </div>
    </div>
  )
}
