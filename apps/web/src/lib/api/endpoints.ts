import { queryString, requestJson } from './client'
import { ApiError } from './errors'
import type {
  AckResult,
  AnalyticsData,
  Department,
  DispatchResult,
  EventPage,
  IncidentDetail,
  IncidentPage,
  IncidentStatus,
  IncidentType,
  LinkPatchResult,
  ReportPayload,
  ResetResult,
  RetryResult,
  ScenarioName,
  Session,
  Severity,
  Snapshot,
  StepResult,
  TopologyState,
  TraceRequest,
  TraceResult,
} from './types'

export const sites = [
  { name: 'Hospital', id: 'HRouter', color: 'var(--color-lavender)' },
  { name: 'Police', id: 'PRouter', color: 'var(--color-electric-blue)' },
  { name: 'Fire', id: 'FRouter', color: 'var(--color-sunburst)' },
  { name: 'Rescue', id: 'RRouter', color: 'var(--color-mint-pop)' },
] as const

export interface OperationalLinkMeta {
  id: string
  label: string
  endpoints: string
  backup: boolean
  note: string
  purpose: string
}

export const OPERATIONAL_LINKS: readonly OperationalLinkMeta[] = [
  {
    id: 'link-26',
    purpose: 'This cable connects Hospital to the network.',
    label: 'Hospital uplink',
    endpoints: 'HRouter to CentralSwitch',
    backup: false,
    note: 'Primary hospital path to central services.',
  },
  {
    id: 'link-27',
    purpose: 'This cable connects Police to the network.',
    label: 'Police uplink',
    endpoints: 'PRouter to CentralSwitch',
    backup: false,
    note: 'Primary police path to central services.',
  },
  {
    id: 'link-28',
    purpose: 'This cable connects Fire to the network.',
    label: 'Fire uplink',
    endpoints: 'FRouter to CentralSwitch',
    backup: false,
    note: 'Primary fire path to central services.',
  },
  {
    id: 'link-29',
    purpose: 'This cable connects Rescue to the network.',
    label: 'Rescue uplink',
    endpoints: 'RRouter to CentralSwitch',
    backup: false,
    note: 'Primary rescue path to central services.',
  },
  {
    id: 'link-30',
    purpose: 'This cable connects all four teams to the central computers.',
    label: 'Central backbone',
    endpoints: 'CentralSwitch to CentralRouter',
    backup: false,
    note: 'Shared VLAN 100 access link to the central server router.',
  },
  {
    id: 'link-33',
    purpose: 'This cable gives Hospital and Police a second way to exchange messages.',
    label: 'Hospital to Police backup',
    endpoints: 'HRouter to PRouter',
    backup: true,
    note: 'Backup link with observed OSPF cost 100.',
  },
  {
    id: 'link-34',
    purpose: 'This cable gives Fire and Rescue a second way to exchange messages.',
    label: 'Fire to Rescue backup',
    endpoints: 'FRouter to RRouter',
    backup: true,
    note: 'Backup link with observed OSPF cost 100.',
  },
] as const

export function vlans(snapshot: Snapshot, id: string) {
  return snapshot.nodes.find((n) => n.id === id)?.saved_interfaces?.filter((i) => i.dot1q) ?? []
}

export function routedEndpoints(snapshot: Snapshot) {
  return snapshot.nodes.filter(
    (node) => node.type !== 'Switch' && node.type !== 'Power Distribution Device',
  )
}

export async function health({ signal }: { signal?: AbortSignal } = {}): Promise<string> {
  const data = await requestJson<{ status: string }>('health', {
    signal,
    expectedSource: 'service',
  })
  if (data.status !== 'ok') {
    throw new ApiError({
      message: 'Unknown API status',
      code: 'invalid_envelope',
      kind: 'envelope',
    })
  }
  return data.status
}

export async function readiness({ signal }: { signal?: AbortSignal } = {}): Promise<string> {
  const data = await requestJson<{ status: string }>('ready', {
    signal,
    expectedSource: 'service',
  })
  if (data.status !== 'ready') {
    throw new ApiError({ message: 'API not ready', code: 'invalid_envelope', kind: 'envelope' })
  }
  return data.status
}

export async function topology({ signal }: { signal?: AbortSignal } = {}): Promise<Snapshot> {
  const data = await requestJson<Snapshot>('topology', {
    signal,
    expectedSource: 'saved_packet_tracer_snapshot',
  })
  if (
    data?.schema_version !== 1 ||
    data.source?.runtime_verified !== false ||
    !Array.isArray(data.nodes) ||
    !Array.isArray(data.links)
  ) {
    throw new ApiError({
      message: 'Unexpected topology',
      code: 'invalid_envelope',
      kind: 'envelope',
    })
  }
  return data
}

export function startSession(idempotencyKey: string, seed?: number): Promise<Session> {
  return requestJson<Session>('sessions', {
    method: 'POST',
    body: seed !== undefined ? { seed } : {},
    csrfToken: 'create',
    idempotencyKey,
  })
}

export function currentSession(signal?: AbortSignal): Promise<Session> {
  return requestJson<Session>('session', { signal })
}

export function resetSession(
  expectedVersion: number,
  csrfToken: string,
  idempotencyKey: string,
): Promise<ResetResult> {
  return requestJson<ResetResult>('session/reset', {
    method: 'POST',
    body: { expected_version: expectedVersion },
    csrfToken,
    idempotencyKey,
  })
}

export function listDepartments(signal?: AbortSignal): Promise<Department[]> {
  return requestJson<Department[]>('departments', { signal })
}

export function listIncidents(
  filters: {
    cursor?: string
    limit?: number
    severity?: Severity | ''
    type?: IncidentType | ''
    status?: IncidentStatus | ''
  } = {},
  signal?: AbortSignal,
): Promise<IncidentPage> {
  return requestJson<IncidentPage>(`incidents${queryString(filters)}`, { signal })
}

export function getIncident(id: string, signal?: AbortSignal): Promise<IncidentDetail> {
  return requestJson<IncidentDetail>(`incidents/${encodeURIComponent(id)}`, { signal })
}

export function reportIncident(
  payload: ReportPayload,
  csrfToken: string,
  idempotencyKey: string,
): Promise<IncidentDetail> {
  return requestJson<IncidentDetail>('incidents', {
    method: 'POST',
    body: payload,
    csrfToken,
    idempotencyKey,
  })
}

export function generateIncident(
  payload: { scenario?: ScenarioName; seed?: number },
  csrfToken: string,
  idempotencyKey: string,
): Promise<IncidentDetail> {
  return requestJson<IncidentDetail>('incidents/generate', {
    method: 'POST',
    body: payload,
    csrfToken,
    idempotencyKey,
  })
}

export function dispatchIncident(
  incidentId: string,
  expectedVersion: number,
  csrfToken: string,
  idempotencyKey: string,
): Promise<DispatchResult> {
  return requestJson<DispatchResult>(`incidents/${encodeURIComponent(incidentId)}/dispatch`, {
    method: 'POST',
    body: { expected_version: expectedVersion },
    csrfToken,
    idempotencyKey,
  })
}

export function retryNotification(
  incidentId: string,
  notificationId: string,
  expectedVersion: number,
  csrfToken: string,
  idempotencyKey: string,
): Promise<RetryResult> {
  return requestJson<RetryResult>(
    `incidents/${encodeURIComponent(incidentId)}/notifications/${encodeURIComponent(notificationId)}/retry`,
    {
      method: 'POST',
      body: { expected_version: expectedVersion },
      csrfToken,
      idempotencyKey,
    },
  )
}

export function acknowledgeNotification(
  incidentId: string,
  notificationId: string,
  expectedVersion: number,
  csrfToken: string,
  idempotencyKey: string,
): Promise<AckResult> {
  return requestJson<AckResult>(
    `incidents/${encodeURIComponent(incidentId)}/notifications/${encodeURIComponent(notificationId)}/ack`,
    {
      method: 'POST',
      body: { expected_version: expectedVersion },
      csrfToken,
      idempotencyKey,
    },
  )
}

export function transitionIncident(
  incidentId: string,
  expectedVersion: number,
  target: 'responding' | 'resolved' | 'cancelled',
  csrfToken: string,
  idempotencyKey: string,
): Promise<IncidentDetail> {
  return requestJson<IncidentDetail>(`incidents/${encodeURIComponent(incidentId)}/transition`, {
    method: 'POST',
    body: { expected_version: expectedVersion, target },
    csrfToken,
    idempotencyKey,
  })
}

export function advanceSimulation(
  expectedVersion: number,
  seconds: number,
  csrfToken: string,
  idempotencyKey: string,
): Promise<StepResult> {
  return requestJson<StepResult>('simulation/step', {
    method: 'POST',
    body: { expected_version: expectedVersion, seconds },
    csrfToken,
    idempotencyKey,
  })
}

export function listEvents(
  filters: { cursor?: string; limit?: number } = {},
  signal?: AbortSignal,
): Promise<EventPage> {
  return requestJson<EventPage>(`events${queryString(filters)}`, { signal })
}

export function getAnalytics(
  filters: {
    from?: string
    to?: string
    type?: IncidentType | ''
    status?: IncidentStatus | ''
  } = {},
  signal?: AbortSignal,
): Promise<AnalyticsData> {
  return requestJson<AnalyticsData>(`analytics${queryString(filters)}`, { signal })
}

export function getTopologyState(signal?: AbortSignal): Promise<TopologyState> {
  return requestJson<TopologyState>('topology/state', { signal })
}

export function patchTopologyLink(
  linkId: string,
  disabled: boolean,
  expectedRevision: number,
  csrfToken: string,
  idempotencyKey: string,
): Promise<LinkPatchResult> {
  return requestJson<LinkPatchResult>(`topology/links/${encodeURIComponent(linkId)}`, {
    method: 'PATCH',
    body: { disabled, expected_revision: expectedRevision },
    csrfToken,
    idempotencyKey,
  })
}

// POST /network/trace is an authenticated read-only computation, so it sends CSRF without an Idempotency-Key.
export function traceNetwork(payload: TraceRequest, csrfToken: string): Promise<TraceResult> {
  return requestJson<TraceResult>('network/trace', {
    method: 'POST',
    body: payload,
    csrfToken,
  })
}
