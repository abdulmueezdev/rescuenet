import { useMemo, useState } from 'react'
import { StateNotice } from '../../components/StateNotice'
import { StatusBadge, toneForStatus } from '../../components/StatusBadge'
import {
  type Snapshot,
  type TraceMode,
  type TraceProtocol,
  type TraceResult,
  describeApiError,
  routedEndpoints,
  traceNetwork,
} from '../../lib/api'
import { STATUS_LABELS, labelFor } from '../../lib/format'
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

export function RouteTracePanel({ snapshot }: { snapshot: Snapshot | undefined }) {
  const { session, handleAuthError } = useSession()
  const endpoints = useMemo(() => (snapshot ? routedEndpoints(snapshot) : []), [snapshot])
  const [sourceId, setSourceId] = useState('HTTP')
  const [destinationId, setDestinationId] = useState('HOp1')
  const [protocol, setProtocol] = useState<TraceProtocol>('icmp')
  const [mode, setMode] = useState<TraceMode>('echo')
  const [tracing, setTracing] = useState(false)
  const [traceError, setTraceError] = useState<string | null>(null)
  const [result, setResult] = useState<TraceResult | null>(null)

  const currentProtocol =
    PROTOCOL_OPTIONS.find((item) => item.value === protocol) ?? PROTOCOL_OPTIONS[0]

  async function handleTrace(event: React.FormEvent) {
    event.preventDefault()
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
      setResult(data)
    } catch (err) {
      if (handleAuthError(err)) return
      setTraceError(describeApiError(err))
    } finally {
      setTracing(false)
    }
  }

  return (
    <section className="panel stack-md tabular-nums" aria-labelledby="trace-heading">
      <div>
        <h2 id="trace-heading">Modeled route and ACL inspector</h2>
        <p className="meta-line">
          Read-only Dijkstra and SERVER-ACCESS ACL inspection across the 27 routed endpoints. Layer
          2 switches and auxiliary power devices are excluded.
        </p>
      </div>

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
                  {m}
                </option>
              ))}
            </select>
          </div>
        </div>

        <button type="submit" className="pill primary" disabled={tracing}>
          {tracing ? 'Tracing route…' : 'Trace modeled route'}
        </button>
      </form>

      {traceError && <StateNotice kind="error" title="Trace error" message={traceError} />}

      {result && (
        <section className="trace-box stack-md" aria-label="Modeled trace result">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <strong>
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
            Topology rev {result.topology_revision} · Mechanism {result.routing_mechanism} · Class{' '}
            {result.path_class} · Cost{' '}
            {result.route_cost !== null ? result.route_cost : 'Unreachable'} (observed{' '}
            {result.cost_breakdown.observed_config_cost}, illustrative{' '}
            {result.cost_breakdown.illustrative_model_cost})
          </p>

          {result.unreachable_reason && <p className="field-error">{result.unreachable_reason}</p>}

          {result.logical_route.length > 0 && (
            <p className="trace-path">
              <strong>Logical path:</strong> {result.logical_route.join(' -> ')}
            </p>
          )}

          {result.physical_links.length > 0 && (
            <div className="link-chip-row">
              <strong>Physical links:</strong>
              {result.physical_links.map((lid) => {
                const isBackupLink = lid === 'link-33' || lid === 'link-34'
                return (
                  <span key={lid} className={isBackupLink ? 'link-chip backup' : 'link-chip'}>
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
        </section>
      )}
    </section>
  )
}
