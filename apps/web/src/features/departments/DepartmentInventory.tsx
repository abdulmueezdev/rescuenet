import { useQuery } from '@tanstack/react-query'
import { DepartmentIcon } from '../../components/DepartmentIcon'
import { sites, topology, vlans } from '../../lib/api'

export function DepartmentInventory({ showInventory }: { showInventory: boolean }) {
  const query = useQuery({ queryKey: ['topology'], queryFn: topology })
  if (query.isPending) {
    return (
      <p className="wrap py-12" role="status">
        Loading the saved network…
      </p>
    )
  }
  if (query.isError) {
    return (
      <div className="wrap py-12" role="alert">
        Couldn’t load the saved network.{' '}
        <button type="button" onClick={() => query.refetch()}>
          Retry
        </button>
      </div>
    )
  }
  const data = query.data
  return (
    <section className="wrap inventory tabular-nums">
      <div className="summary">
        <h2>Department networks</h2>
        <p>
          {data.nodes.length} devices · {data.links.length} links
        </p>
      </div>
      <ul className="sites grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {sites.map((site) => {
          const tags = vlans(data, site.id)
          return (
            <li key={site.id} style={{ background: site.color }}>
              <DepartmentIcon name={site.name} />
              <div>
                <h3>{site.name}</h3>
                <p>
                  {site.id} · VLANs {tags.map((i) => i.dot1q).join(' & ')}
                </p>
              </div>
            </li>
          )
        })}
      </ul>
      <p className="source text-pretty">
        Saved Cisco Packet Tracer {data.source.packet_tracer_version} snapshot. Connectivity hasn’t
        been tested in Packet Tracer.
      </p>
      {showInventory && (
        <div className="inventory-list">
          <h2>Saved inventory</h2>
          <p>
            Static snapshot extracted from {data.source.filename} (SHA-256{' '}
            {data.source.sha256.slice(0, 12)}). Runtime verification remains false.
          </p>
          <details>
            <summary>Devices ({data.nodes.length})</summary>
            <ul>
              {data.nodes.map((n) => (
                <li key={n.id}>
                  {n.id} · {n.type}
                </li>
              ))}
            </ul>
          </details>
          <details>
            <summary>Links ({data.links.length})</summary>
            <ul>
              {data.links.map((l) => (
                <li key={l.id}>
                  {l.source} ↔ {l.target}
                  {l.backup && ' (backup)'}
                </li>
              ))}
            </ul>
          </details>
        </div>
      )}
    </section>
  )
}
