export type DepartmentId = 'hospital' | 'police' | 'fire' | 'rescue'
export type ResourceKind = 'ambulance' | 'patrol' | 'fire_engine' | 'rescue_team'
export type IncidentType = 'medical' | 'fire' | 'security' | 'disaster'
export type Severity = 'low' | 'medium' | 'high' | 'critical'
export type IncidentStatus =
  'reported' | 'classified' | 'dispatching' | 'responding' | 'resolved' | 'cancelled'
export type NotificationStatus =
  'pending' | 'delivered' | 'acknowledged' | 'blocked' | 'unreachable'
export type ScenarioName = 'medical_small' | 'fire_multi' | 'security' | 'disaster_critical'
export type TraceProtocol = 'dns' | 'http' | 'ftp' | 'smtp' | 'pop3' | 'icmp' | 'other_ip'
export type TraceMode = 'udp' | 'tcp' | 'control' | 'active_data' | 'passive_data' | 'echo'
export type ShortageReason =
  | 'insufficient_capacity'
  | 'notification_pending'
  | 'notification_not_acknowledged'
  | 'notification_blocked'
  | 'notification_unreachable'
  | 'current_network_unreachable'
  | 'notification_not_eligible'

export interface ApiMeta {
  request_id: string
  source: string
}

export interface ApiEnvelope<T> {
  data: T
  meta: ApiMeta
}

export interface Device {
  id: string
  name: string
  type: 'Router' | 'Switch' | 'Pc' | 'Server' | 'Power Distribution Device'
  model: string
  saved_power: boolean
  position: { x: number; y: number }
  ipv4?: {
    address: string | null
    mask: string | null
    gateway: string | null
    dns: string | null
    dhcp_enabled: boolean
  }
  saved_interfaces?: {
    name?: string
    dot1q?: string
    address_mask?: string
    nat?: string
    acl?: string
    ospf_cost?: string
    shutdown?: boolean
  }[]
}

export interface SnapshotLink {
  id: string
  source: string
  target: string
  source_port: string
  target_port: string
  medium: string
  cable_type: string
  saved_functional_flag: boolean
  backup: boolean
}

export interface SnapshotProvenance {
  kind: 'saved_snapshot'
  filename: 'cnproject.pkt'
  sha256: string
  packet_tracer_version: string
  runtime_verified: false
}

export interface ModelProvenance {
  source: 'educational_simulation'
  snapshot_source: 'cnproject.pkt'
  snapshot_sha256: string
  runtime_verified: false
  backbone_illustrative_cost: 1
  backup_observed_cost: 100
}

export interface Snapshot {
  schema_version: 1
  source: SnapshotProvenance
  nodes: Device[]
  links: SnapshotLink[]
  dns_records: { name: string; type: string; address: string }[]
  notes: string[]
}

export interface SessionLimits {
  incidents: 100
  events: 1000
  recovery_events: 500
  resets: 20
}

export interface Session {
  id: string
  seed: number
  version: number
  sim_time_s: number
  topology_revision: number
  expires_at: string
  limits: SessionLimits
  csrf_token: string
}

export type ResetResult = Omit<Session, 'csrf_token'>

export interface Department {
  id: DepartmentId
  display_name: string
  snapshot_router_id: string
  operations_vlan: number
  capacity: number
  available: number
  reachability: 'modeled_reachable' | 'modeled_unreachable' | 'unknown'
  router_reachable: boolean
  endpoint_reachable: boolean
  representative_origin: string
  representative_endpoint: string
  route_cost: number | null
  uses_backup: boolean
  reachability_source: 'educational_simulation'
  resource_kind: ResourceKind
}

export interface ScoreReason {
  reason: string
  points: number
}

export interface NotificationTrace {
  notification_id: string
  incident_id: string
  department_id: DepartmentId
  attempt_number: number
  origin: string
  destination: string
  proxy_protocol: 'icmp'
  proxy_note: string
  topology_revision: number
  outcome: 'delivered' | 'unreachable' | 'blocked'
  model_outcome: 'permitted' | 'unreachable' | 'blocked_by_acl' | 'unsupported'
  reason: string
  logical_path: string[]
  physical_nodes: string[]
  physical_links: string[]
  route_cost: number | null
  cost_breakdown: { observed_config_cost: number; illustrative_model_cost: number }
  path_class: 'primary' | 'backup' | 'local' | 'none'
  uses_backup: boolean
  snapshot_provenance: SnapshotProvenance
  model_provenance: ModelProvenance
  simulated_s: number
  recorded_at: string
}

export interface AckTrace {
  origin: string
  destination: string
  proxy_protocol: 'icmp'
  proxy_note: string
  topology_revision: number
  outcome: 'permitted'
  logical_path: string[]
  physical_nodes: string[]
  physical_links: string[]
  route_cost: number
  path_class: 'primary' | 'backup' | 'local'
  uses_backup: boolean
  simulated_s: number
  recorded_at: string
}

export interface Notification {
  id: string
  incident_id: string
  department_id: DepartmentId
  status: NotificationStatus
  attempt_count: number
  required_resources: Partial<Record<ResourceKind, number>>
  path_trace: NotificationTrace | null
  ack_trace: AckTrace | null
  created_at: string
  updated_at: string
}

export interface Allocation {
  id: string
  incident_id: string
  department_id: DepartmentId
  resource_kind: ResourceKind
  units: number
  status: 'active' | 'released'
  created_at: string
  released_at: string | null
}

export interface EventItem {
  id: string
  incident_id: string | null
  event_seq: number
  simulated_s: number
  created_at: string
  event_type: string
  payload: Record<string, unknown>
}

export interface Incident {
  id: string
  type: IncidentType
  site: DepartmentId
  affected_count: number
  immediate_danger: boolean
  hazard_active: boolean
  infrastructure_blocked: boolean
  score: number
  severity: Severity
  score_breakdown: ScoreReason[]
  description: string | null
  scenario: ScenarioName | null
  status: IncidentStatus
  version: number
  reported_sim_s: number
  responded_sim_s: number | null
  resolved_sim_s: number | null
  created_at: string
  updated_at: string
}

export interface IncidentDetail extends Incident {
  notifications: Notification[]
  timeline: EventItem[]
  allocations: Allocation[]
}

export interface IncidentPage {
  items: Incident[]
  next_cursor: string | null
}

export interface EventPage {
  items: EventItem[]
  next_cursor: string | null
}

export interface ReportPayload {
  type: IncidentType
  site: DepartmentId
  affected_count: number
  immediate_danger: boolean
  hazard_active: boolean
  infrastructure_blocked: boolean
  description?: string
}

export interface DeliveryAttemptSummary {
  notification_id: string
  department_id: DepartmentId
  attempt_number: number
  status: 'delivered' | 'unreachable' | 'blocked'
  reason: string
  topology_revision: number
  route_cost: number | null
  uses_backup: boolean
  path_trace: NotificationTrace
}

export interface ResourceOutcome {
  department_id: DepartmentId
  resource_kind: ResourceKind
  required_units: number
  previously_allocated_units: number
  newly_allocated_units: number
  outstanding_units: number
  shortage_reason: ShortageReason | null
}

export interface DispatchResult {
  id: string
  status: 'dispatching'
  version: number
  topology_revision: number
  delivery_attempts: DeliveryAttemptSummary[]
  resources: ResourceOutcome[]
}

export interface RetryResult {
  id: string
  incident_id: string
  department_id: DepartmentId
  status: 'delivered' | 'unreachable' | 'blocked'
  attempt_count: number
  max_attempts: 5
  incident_version: number
  topology_revision: number
  reason: string
  path_trace: NotificationTrace
  event_seq: number
}

export interface AckResult {
  id: string
  incident_id: string
  status: 'acknowledged'
  incident_version: number
  topology_revision: number
  ack_trace: AckTrace
}

export interface StepResult {
  version: number
  sim_time_s: number
  event_seq: number
}

export interface TopologyState {
  topology_revision: number
  disabled_links: string[]
  snapshot_provenance: SnapshotProvenance
  model_provenance: ModelProvenance
}

export interface LinkPatchResult {
  link_id: string
  disabled: boolean
  changed: boolean
  topology_revision: number
  disabled_links: string[]
  event_seq: number | null
}

export interface TraceRequest {
  source_id: string
  destination_id: string
  protocol: TraceProtocol
  mode?: TraceMode
  port?: number
}

export interface AclDecision {
  evaluated: boolean
  acl_name: 'SERVER-ACCESS'
  interface: string
  direction: 'out'
  transport_protocol: 'tcp' | 'udp' | 'icmp'
  destination_port: number | null
  decision: 'permit' | 'deny' | 'not_applicable' | 'unsupported'
  matched_rule: string | null
  reason: string
}

export interface TraceStep {
  id: string
  kind: string
  title: string
  explanation: string
  nodes: string[]
  links: string[]
  packet: {
    protocol: string
    mode: string
    port: number | null
    source_label: string
    destination_label: string
  }
  decision: string
}

export interface TraceResult {
  disabled_links: string[]
  source_id: string
  destination_id: string
  protocol: TraceProtocol
  mode: string
  port: number | null
  topology_revision: number
  snapshot_provenance: SnapshotProvenance
  model_provenance: ModelProvenance
  model_assumptions: string[]
  routing_mechanism: string
  path_class: 'primary' | 'backup' | 'local' | 'none'
  uses_backup: boolean
  route_cost: number | null
  cost_breakdown: { observed_config_cost: number; illustrative_model_cost: number }
  logical_route: string[]
  physical_nodes: string[]
  physical_links: string[]
  outcome: 'permitted' | 'blocked_by_acl' | 'unreachable' | 'unsupported'
  unreachable_reason: string | null
  acl: AclDecision
  dijkstra_steps: Record<string, unknown>[]
  steps: TraceStep[]
}

export interface AnalyticsCommunication {
  event_seq: number
  incident_id: string
  incident_type: IncidentType
  incident_site: DepartmentId
  incident_location: string
  incident_description: string | null
  notification_id: string | null
  direction: 'delivery' | 'acknowledgment'
  department_id: DepartmentId
  attempt_number: number | null
  outcome: 'delivered' | 'unreachable' | 'blocked' | 'acknowledged' | 'unknown'
  origin: string | null
  destination: string | null
  path_class: 'primary' | 'backup' | 'local' | 'none' | null
  route_cost: number | null
  topology_revision: number | null
  simulated_s: number
  recorded_at: string
}

export interface AnalyticsData {
  filters: {
    from: string | null
    to: string | null
    type: IncidentType | null
    status: IncidentStatus | null
  }
  metric_scopes: {
    incidents: 'filtered_incident_cohort'
    notifications: 'filtered_incident_cohort'
    delivery_attempts: 'filtered_incident_cohort'
    response_time: 'filtered_incident_cohort'
    communications: 'filtered_incident_cohort'
    departments: 'current_session_state'
  }
  incidents: {
    total: number
    resolved_count: number
    cancelled_count: number
    by_status: Record<IncidentStatus, number>
    by_severity: Record<Severity, number>
    by_type: Record<IncidentType, number>
  }
  notifications: {
    total: number
    delivered_total: number
    awaiting_reply_count: number
    replied_count: number
    by_status: Record<NotificationStatus, number>
  }
  delivery_attempts: {
    total: number
    succeeded: number
    failed: number
    unreachable: number
    blocked: number
    denominator: number
    success_rate: number | null
    failure_rate: number | null
    unit: 'attempts'
  }
  response_time: {
    average_sim_s: number | null
    included_count: number
    excluded_unresponded_count: number
    denominator: number
    unit: 'simulated_seconds'
  }
  communications: AnalyticsCommunication[]
  departments: Department[]
  topology_revision: number
  sim_time_s: number
  as_of: string
  source: 'educational_simulation'
  runtime_verified: false
}
