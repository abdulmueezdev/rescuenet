import { TermChip } from '../../components/TermChip'
import { DepartmentIcon } from '../../components/DepartmentIcon'
import { StatusBadge } from '../../components/StatusBadge'
import type { Department } from '../../lib/api'
import { RESOURCE_LABELS, labelFor } from '../../lib/format'

const deptBg: Record<string, string> = {
  hospital: 'var(--color-lavender)',
  police: 'var(--color-electric-blue)',
  fire: 'var(--color-sunburst)',
  rescue: 'var(--color-mint-pop)',
}

export function DepartmentStatusList({
  departments,
  compact = false,
}: {
  departments: Department[]
  compact?: boolean
}) {
  return (
    <ul className="dept-status-list tabular-nums">
      {departments.map((dept) => {
        const reachable = dept.reachability === 'modeled_reachable'
        const ratio =
          dept.capacity > 0 ? Math.max(0, Math.min(1, dept.available / dept.capacity)) : 0
        const reachLabel = !reachable
          ? 'Unreachable'
          : dept.uses_backup
            ? 'Reachable (backup)'
            : 'Reachable'
        const reachTone = !reachable ? 'danger' : dept.uses_backup ? 'warn' : 'ok'
        const reachGlyph = !reachable ? 'cross' : dept.uses_backup ? 'route' : 'check'

        return (
          <li key={dept.id} className="dept-status-card">
            <div className="dept-status-head">
              <div className="dept-status-title">
                <span className="dept-icon-chip" style={{ backgroundColor: deptBg[dept.id] }}>
                  <DepartmentIcon name={dept.display_name} size={32} />
                </span>
                <div>
                  <h3>{dept.display_name}</h3>
                  {!compact && (
                    <p className="meta-line">
                      {dept.snapshot_router_id} · VLAN {dept.operations_vlan} · Endpoint{' '}
                      {dept.representative_endpoint}
                    </p>
                  )}
                </div>
              </div>
              <StatusBadge label={reachLabel} tone={reachTone} glyph={reachGlyph} />
            </div>

            {reachable && dept.uses_backup && (
              <TermChip term="Backup path" label="How can messages still arrive?" />
            )}
            <div className="dept-status-metrics">
              <div>
                <span className="metric-label">
                  {labelFor(RESOURCE_LABELS, dept.resource_kind)}s
                </span>
                <p className="metric-value">
                  {dept.available} / {dept.capacity} available
                </p>
                <div
                  className="pool-bar"
                  role="img"
                  aria-label={`${dept.display_name}: ${dept.available} of ${dept.capacity} ${labelFor(RESOURCE_LABELS, dept.resource_kind)} units available`}
                >
                  <div className="pool-bar-fill" style={{ transform: `scaleX(${ratio})` }} />
                </div>
              </div>
              {compact ? (
                <details className="fact-disclosure">
                  <summary>Network & VLAN facts</summary>
                  <p className="meta-line">
                    {dept.snapshot_router_id} · VLAN {dept.operations_vlan} ·{' '}
                    {dept.representative_endpoint}
                  </p>
                  <p className="meta-line">
                    {dept.route_cost !== null
                      ? `Modeled cost ${dept.route_cost}`
                      : 'No modeled route'}
                  </p>
                  {dept.route_cost !== null && (
                    <TermChip term="Route cost" label="What does cost mean?" />
                  )}
                  {dept.router_reachable !== dept.endpoint_reachable && (
                    <p className="meta-line">
                      Router {dept.router_reachable ? 'reachable' : 'unreachable'}, endpoint{' '}
                      {dept.endpoint_reachable ? 'reachable' : 'unreachable'}
                    </p>
                  )}
                </details>
              ) : (
                <div className="dept-route-meta">
                  <span>
                    {dept.route_cost !== null
                      ? `Modeled cost ${dept.route_cost}`
                      : 'No modeled route'}
                  </span>
                  {dept.route_cost !== null && (
                    <TermChip term="Route cost" label="What does cost mean?" />
                  )}
                  {dept.router_reachable !== dept.endpoint_reachable && (
                    <span>
                      Router {dept.router_reachable ? 'reachable' : 'unreachable'}, endpoint{' '}
                      {dept.endpoint_reachable ? 'reachable' : 'unreachable'}
                    </span>
                  )}
                </div>
              )}
            </div>
          </li>
        )
      })}
    </ul>
  )
}
