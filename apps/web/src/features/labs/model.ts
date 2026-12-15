import type { AckTrace, ModelProvenance, NotificationTrace, Snapshot, TraceResult } from '../../lib/api'

export interface Step {
  id: string
  title: string
  explanation: string
  changed: string
  nodes: string[]
  links: string[]
  packet: Record<string, string>
  decision: string
  algorithm?: {
    tentative_distances: Record<string, number | null>
    settled_nodes: string[]
    current_node: string
    examined_neighbor: string | null
    predecessor: string | null
    proposed_cost: number | null
    relaxed: boolean
  } | null
}

export interface Walkthrough {
  steps: Step[]
  model_assumptions: string[]
  model_provenance: ModelProvenance
  topology_revision: number
  logical_route: string[]
  route_cost: number | null
  outcome: string
  summary: string
  disabled_links: string[]
  disabled_links_known?: boolean
  mappings: Record<string, string>[]
}

export interface Lesson extends Walkthrough {
  lesson: string
  scenario: string
}

export function routeWalkthrough(trace: TraceResult): Walkthrough {
  return {
    ...trace,
    disabled_links_known: true,
    mappings: [],
    summary:
      trace.outcome === 'permitted'
        ? `The packet can reach ${trace.destination_id}. ${trace.acl.reason}`
        : trace.unreachable_reason
          ? (trace.steps.at(-1)?.explanation ?? 'No route is available.')
          : trace.acl.reason,
    steps: trace.steps.map((step) => ({
      ...step,
      title: step.title
        .replace('ospf_backup_link', 'backup link')
        .replace('backbone_vlan100', 'VLAN 100'),
      explanation: step.explanation
        .replace('observed_config', 'saved cost')
        .replace('illustrative_model', 'example cost'),
      // An ACL check identifies the inspected interface, not a transmitted hop.
      nodes: step.kind === 'acl_evaluation' ? step.nodes.slice(0, 1) : step.nodes,
      links: step.kind === 'acl_evaluation' ? [] : step.links,
      changed:
        step.kind === 'acl_evaluation'
          ? trace.acl.reason
          : step.decision === 'unreachable'
            ? 'Forwarding stops here.'
            : step.kind === 'ospf_hop'
              ? 'The router passes the packet to the next router on the lowest-cost available path.'
              : step.nodes.join(' → '),
      packet: {
        Protocol: step.packet.protocol,
        Mode: step.packet.mode,
        Port: String(step.packet.port ?? 'None'),
        From: step.packet.source_label,
        To: step.packet.destination_label,
      },
    })),
  }
}

export type RecordedDeliveryTrace = Pick<
  NotificationTrace,
  | 'origin'
  | 'destination'
  | 'topology_revision'
  | 'outcome'
  | 'reason'
  | 'logical_path'
  | 'physical_links'
  | 'route_cost'
  | 'uses_backup'
> & Partial<NotificationTrace>

export type RecordedCommunication =
  | { kind: 'delivery'; trace: RecordedDeliveryTrace }
  | { kind: 'acknowledgment'; trace: AckTrace }

/** Build playback only from a recorded link sequence that validates against the saved snapshot. */
export function recordedWalkthrough(
  communication: RecordedCommunication,
  snapshot: Snapshot,
): Walkthrough | null {
  const { trace } = communication
  const nodesById = new Map(snapshot.nodes.map((node) => [node.id, node]))
  const linksById = new Map(snapshot.links.map((link) => [link.id, link]))
  if (!nodesById.has(trace.origin) || !nodesById.has(trace.destination)) return null

  let physicalNodes = [...(trace.physical_nodes ?? [])]
  if (physicalNodes.length === 0 && trace.physical_links.length === 0) {
    physicalNodes = [trace.origin]
  } else if (physicalNodes.length === 0) {
    physicalNodes = [trace.origin]
    let current = trace.origin
    for (const id of trace.physical_links) {
      const link = linksById.get(id)
      if (!link) return null
      const next = link.source === current ? link.target : link.target === current ? link.source : null
      if (!next) return null
      physicalNodes.push(next)
      current = next
    }
  }
  if (physicalNodes[0] !== trace.origin || physicalNodes.some((id) => !nodesById.has(id))) return null
  if (trace.physical_links.length !== Math.max(0, physicalNodes.length - 1)) return null
  for (const [index, linkId] of trace.physical_links.entries()) {
    const link = linksById.get(linkId)
    const from = physicalNodes[index]
    const to = physicalNodes[index + 1]
    if (
      !link ||
      !((link.source === from && link.target === to) || (link.target === from && link.source === to))
    ) return null
  }
  const successful = communication.kind === 'acknowledgment' || trace.outcome === 'delivered'
  if (successful && physicalNodes.at(-1) !== trace.destination) return null

  const provenance: ModelProvenance =
    ('model_provenance' in trace && trace.model_provenance) || {
          source: 'educational_simulation',
          snapshot_source: snapshot.source.filename,
          snapshot_sha256: snapshot.source.sha256,
          runtime_verified: false,
          backbone_illustrative_cost: 1,
          backup_observed_cost: 100,
        }
  const failedDecision =
    communication.kind === 'delivery' && communication.trace.outcome !== 'delivered'
      ? communication.trace.model_outcome === 'blocked_by_acl'
        ? 'blocked_by_acl'
        : 'unreachable'
      : 'forward'
  const hopCount = trace.physical_links.length
  const steps: Step[] =
    hopCount > 0
      ? trace.physical_links.map((linkId, index) => {
          const from = nodesById.get(physicalNodes[index])
          const to = nodesById.get(physicalNodes[index + 1])
          const link = linksById.get(linkId)
          const role = (type: string) =>
            type === 'Router'
              ? 'routes traffic between networks'
              : type === 'Switch'
                ? 'forwards frames inside a local network'
                : type === 'Server'
                  ? 'hosts the modeled service'
                  : 'sends or receives the modeled message'
          return {
            id: `${communication.kind}-${trace.topology_revision}-${index}-${linkId}`,
            title: `${from?.id} → ${to?.id}`,
            explanation: `${from?.id} ${role(from?.type ?? '')} across ${linkId} to ${to?.id}, which ${role(to?.type ?? '')}. This cable appears in the recorded ${communication.kind === 'delivery' ? 'forward' : 'return'} path.`,
            changed: `${from?.id} → ${to?.id}`,
            nodes: [physicalNodes[index], physicalNodes[index + 1]],
            links: [linkId],
            packet: {
              Direction: communication.kind === 'delivery' ? 'Notification to department' : 'Acknowledgment to server',
              From: trace.origin,
              To: trace.destination,
              Cable: `${linkId} · ${link?.cable_type ?? 'saved physical link'}`,
              Cost: String(trace.route_cost),
            },
            decision: index === hopCount - 1 ? failedDecision : 'forward',
          }
        })
      : [
          {
            id: `${communication.kind}-${trace.topology_revision}-stopped`,
            title: successful ? `Reached ${trace.destination}` : `Stopped at ${physicalNodes.at(-1)}`,
            explanation: successful
              ? `The recorded path reached ${trace.destination}.`
              : `The recorded path stopped at ${physicalNodes.at(-1)}. No arrival at ${trace.destination} was recorded.`,
            changed: successful ? 'Destination reached' : 'No destination arrival recorded',
            nodes: [physicalNodes.at(-1) ?? trace.origin],
            links: [],
            packet: {
              Direction: communication.kind === 'delivery' ? 'Notification to department' : 'Acknowledgment to server',
              From: trace.origin,
              To: trace.destination,
              Cost: String(trace.route_cost),
            },
            decision: successful ? 'forward' : failedDecision,
          },
        ]
  return {
    steps,
    model_assumptions: [
      'Playback follows the event’s recorded physical links and the saved topology snapshot.',
      'The full historical list of disabled links was not stored. Link states outside the recorded path are unavailable.',
    ],
    model_provenance: provenance,
    topology_revision: trace.topology_revision,
    logical_route: trace.logical_path,
    route_cost: trace.route_cost,
    outcome: communication.kind === 'delivery' ? communication.trace.outcome : 'acknowledged',
    summary: communication.kind === 'delivery'
      ? communication.trace.outcome === 'delivered'
        ? `The notification reached ${communication.trace.destination} over the recorded route.`
        : `Delivery ${communication.trace.outcome} before reaching ${communication.trace.destination}. ${(communication.trace.reason ?? 'Historical reason not recorded').replaceAll('_', ' ')}.`
      : `The acknowledgment returned from ${trace.origin} to ${trace.destination}.`,
    disabled_links: [],
    disabled_links_known: false,
    mappings: [],
  }
}

export function move(cursor: number, delta: number, count: number) {
  return Math.min(count - 1, Math.max(0, cursor + delta))
}
export function historical(
  trace: Pick<Walkthrough, 'topology_revision' | 'model_provenance'>,
  revision: number | undefined,
  digest: string | undefined,
  changed: boolean,
) {
  return (
    changed ||
    trace.topology_revision !== revision ||
    trace.model_provenance.snapshot_sha256 !== digest
  )
}
