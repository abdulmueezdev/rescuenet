import { useFocusView } from './useFocusView'
import { useState } from 'react'
import { sites, type Snapshot, type TopologyState } from '../../lib/api'
import { deviceJob } from './deviceJob'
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
  const { root, focused, setFocused } = useFocusView()
  const [inspecting, inspect] = useState(true)
  const [view, setView] = useState(0)
  const device = snapshot.nodes.find((n) => n.id === selected)
  const connections = snapshot.links.filter((l) => l.source === selected || l.target === selected)
  if (!device) return null
  return (
    <section
      ref={root}
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === 'Escape') setFocused(false)
      }}
      aria-labelledby="explorer-title"
      className={`explorer ${focused ? 'player-focus' : ''}`}
    >
      <div className="player-top">
        <h2 id="explorer-title">Topology · Rev {state.topology_revision}</h2>
        <div className="flex flex-wrap gap-2 field-inline">
          <button type="button" onClick={() => setFocused(!focused)}>
            {focused ? 'Exit map focus' : 'Focus map'}
          </button>
          <button type="button" aria-expanded={inspecting} onClick={() => inspect(!inspecting)}>
            {inspecting ? 'Hide inspector' : 'Show inspector'}
          </button>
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
            key={view + group}
            snapshot={snapshot}
            disabled={state.disabled_links}
            selected={selected}
            onSelect={(id) => {
              select(id)
              inspect(true)
            }}
            group={group}
            route={route}
          />
          <div className="transport">
            {logical.length > 0 && (
              <p>
                <strong>Logical route</strong> · {logical.join(' → ')}
              </p>
            )}
            <p className="meta-line">
              Select any device to inspect it. Zoom to pan or choose a department. Five routers
              share VLAN 100 through CentralSwitch. Power units have no data links.
            </p>
          </div>
        </div>
        <aside hidden={!inspecting} className="insight">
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
              <p aria-live="polite">{deviceJob(device)}</p>
            </div>
          </div>
          <details key={selected}>
            <summary>Saved interfaces and cables</summary>
            <p>Model · {device.model}</p>
            {device.saved_interfaces?.map((i) => (
              <p key={i.name} className="port">
                <strong>{i.name}</strong> {i.dot1q && `· VLAN ${i.dot1q}`}{' '}
                {i.shutdown && 'Shutdown'}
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
          </details>
        </aside>
      </div>
    </section>
  )
}
