import type { ModelProvenance, TraceResult } from '../../lib/api'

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
  mappings: Record<string, string>[]
}

export interface Lesson extends Walkthrough {
  lesson: string
  scenario: string
}

export function routeWalkthrough(trace: TraceResult): Walkthrough {
  return {
    ...trace,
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
