import { useState } from 'react'
import { sites, type Snapshot, type TopologyState } from '../../lib/api'
import { Diagram } from './Diagram'
import { Hardware } from './Hardware'

export function Explorer({
  snapshot,
  state,
  route,
  logical,
}: {
  snapshot: Snapshot
  state: TopologyState
  route: string[]
  logical: string[]
}) {
  const [selected, select] = useState('CentralRouter')
  const [group, setGroup] = useState('')
  const [view, setView] = useState(0)
  const device = snapshot.nodes.find((n) => n.id === selected)
  const connections = snapshot.links.filter((l) => l.source === selected || l.target === selected)
  if (!device) return null
  return (
    <section aria-labelledby="explorer-title" className="explorer">
      <div className="player-top">
        <h2 id="explorer-title">Topology · Rev {state.topology_revision}</h2>
        <div className="flex flex-wrap gap-2 field-inline">
          <select
            aria-label="Department filter"
            value={group}
            onChange={(e) => {
              setGroup(e.target.value)
              select(sites.find((s) => s.name === e.target.value)?.id ?? 'CentralRouter')
            }}
          >
            <option value="">All departments</option>
            {sites.map((s) => (
              <option key={s.id}>{s.name}</option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              setView((x) => x + 1)
              setGroup('')
              select('CentralRouter')
            }}
          >
            Reset view
          </button>
        </div>
      </div>
      <div className="studio">
        <div className="projection">
          <Diagram
            key={view}
            snapshot={snapshot}
            disabled={state.disabled_links}
            selected={selected}
            onSelect={select}
            group={group}
            route={route}
          />
          <div className="transport">
            <p>
              <strong>Logical route</strong> ·{' '}
              {logical.length ? logical.join(' → ') : 'Trace a routed path below.'}
            </p>
            <p className="meta-line">
              Filter by department for a closer view. VLAN 100 connects five OSPF routers through
              CentralSwitch. Solid lines show cables. Dashed lines show backups. × marks a failure.
              Power units are isolated.
            </p>
          </div>
        </div>
        <aside className="insight">
          <div className="field">
            <label htmlFor="inspect">Inspect a device</label>
            <select
              id="inspect"
              value={selected}
              onChange={(e) => {
                select(e.target.value)
                setGroup('')
              }}
            >
              {snapshot.nodes.map((n) => (
                <option key={n.id}>{n.id}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-3">
            <svg width="75" height="66" viewBox="-40 -32 80 64" aria-hidden="true">
              <Hardware type={device.type} color="#4da2ff" />
            </svg>
            <div>
              <strong>{device.id}</strong>
              <p>{device.model}</p>
            </div>
          </div>
          {device.saved_interfaces?.map((i) => (
            <p key={i.name} className="port">
              <strong>{i.name}</strong> {i.dot1q && `· VLAN ${i.dot1q}`} {i.shutdown && 'Shutdown'}
              <br />
              {i.address_mask} {i.nat && `NAT ${i.nat}`} {i.acl}{' '}
              {i.ospf_cost && `OSPF cost ${i.ospf_cost}`}
            </p>
          ))}
          {device.ipv4 && (
            <p>
              Address · {device.ipv4.address ?? 'No saved address'}
              <br />
              Gateway · {device.ipv4.gateway ?? 'Unset'}
              <br />
              DNS · {device.ipv4.dns ?? 'Unset'}
              <br />
              DHCP · {device.ipv4.dhcp_enabled ? 'On' : 'Off'}
            </p>
          )}
          {device.id === 'CentralSwitch' && <p>F0/1–5 · VLAN 100 access ports</p>}
          {sites
            .filter((s) => s.id.replace('Router', 'Switch') === device.id)
            .map((s) => {
              const tags = snapshot.nodes
                .find((n) => n.id === s.id)
                ?.saved_interfaces?.filter((i) => i.dot1q)
              return (
                <p key={s.id}>
                  F0/1–2 · Staff VLAN {tags?.[0]?.dot1q}
                  <br />
                  F0/3–4 · Operations VLAN {tags?.[1]?.dot1q}
                  <br />
                  F0/5 · 802.1Q trunk
                </p>
              )
            })}
          <h3>Connected interfaces</h3>
          {connections.length === 0 && <p>No packet links</p>}
          {connections.map((l) => (
            <p className="port" key={l.id}>
              <strong>
                {l.id}
                {state.disabled_links.includes(l.id) ? ' · Disabled' : ''}
              </strong>
              <br />
              {l.source} {l.source_port} ↔ {l.target} {l.target_port}
            </p>
          ))}
        </aside>
      </div>
    </section>
  )
}
