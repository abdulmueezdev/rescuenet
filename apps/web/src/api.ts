export interface Device {
  id: string
  type: string
  saved_interfaces?: { dot1q?: string; address_mask?: string }[]
}

export interface Snapshot {
  source: { packet_tracer_version: string; runtime_verified: false }
  nodes: Device[]
  links: { id: string; source: string; target: string; backup: boolean }[]
}

async function get(path: string, signal: AbortSignal) {
  const response = await fetch(`/api/v1/${path}`, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
    cache: 'no-store',
  })
  if (!response.ok) throw new Error('Request failed')
  return response.json()
}

export async function health({ signal }: { signal: AbortSignal }) {
  const body = await get('health', signal)
  if (body?.meta?.source !== 'service' || body?.data?.status !== 'ok')
    throw new Error('Unknown API status')
  return body.data.status as string
}

export async function topology({ signal }: { signal: AbortSignal }): Promise<Snapshot> {
  const { data, meta } = await get('topology', signal)
  if (
    meta?.source !== 'saved_packet_tracer_snapshot' ||
    data?.schema_version !== 1 ||
    data.source?.runtime_verified !== false ||
    !Array.isArray(data.nodes) ||
    !Array.isArray(data.links)
  )
    throw new Error('Unexpected topology')
  return data
}

export const sites = [
  { name: 'Hospital', id: 'HRouter', color: 'var(--color-lavender)' },
  { name: 'Police', id: 'PRouter', color: 'var(--color-electric-blue)' },
  { name: 'Fire', id: 'FRouter', color: 'var(--color-sunburst)' },
  { name: 'Rescue', id: 'RRouter', color: 'var(--color-mint-pop)' },
]

export function vlans(snapshot: Snapshot, id: string) {
  return snapshot.nodes.find((n) => n.id === id)?.saved_interfaces?.filter((i) => i.dot1q) ?? []
}
