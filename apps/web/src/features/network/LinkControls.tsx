import { useState } from 'react'
import { StateNotice } from '../../components/StateNotice'
import { StatusBadge, toneForStatus } from '../../components/StatusBadge'
import {
  ApiError,
  OPERATIONAL_LINKS,
  type TopologyState,
  describeApiError,
  patchTopologyLink,
} from '../../lib/api'
import { useSession } from '../session/SessionContext'

export function LinkControls({ topologyState }: { topologyState: TopologyState }) {
  const { session, acquireKey, settleKey, handleAuthError, invalidateSessionData } = useSession()
  const [busyLinkId, setBusyLinkId] = useState<string | null>(null)
  const [patchError, setPatchError] = useState<string | null>(null)
  const [lastUpdate, setLastUpdate] = useState<string | null>(null)

  const disabledSet = new Set(topologyState.disabled_links)

  async function toggleLink(linkId: string, nextDisabled: boolean) {
    if (!session || busyLinkId !== null) return
    setPatchError(null)
    setBusyLinkId(linkId)
    const body = { disabled: nextDisabled, expected_revision: topologyState.topology_revision }
    const slot = `topology:link:${linkId}:rev${topologyState.topology_revision}`
    const { key } = acquireKey(slot, body)
    try {
      const result = await patchTopologyLink(
        linkId,
        nextDisabled,
        topologyState.topology_revision,
        session.csrf_token,
        key,
      )
      settleKey(slot)
      setLastUpdate(
        `${result.link_id} ${result.disabled ? 'disabled' : 'restored'} at topology revision ${result.topology_revision}.`,
      )
      await invalidateSessionData(true)
    } catch (err) {
      if (handleAuthError(err)) return
      settleKey(slot)
      if (err instanceof ApiError && err.code === 'stale_revision') {
        await invalidateSessionData(true).catch(() => {})
        setPatchError('Topology revision changed. Refreshed the latest link overlay.')
      } else {
        setPatchError(describeApiError(err))
      }
    } finally {
      setBusyLinkId(null)
    }
  }

  return (
    <section className="panel stack-md tabular-nums" aria-labelledby="link-controls-heading">
      <div className="panel-head">
        <div>
          <h2 id="link-controls-heading">Session link failure controls</h2>
          <p className="meta-line">
            Topology revision {topologyState.topology_revision} · Disabled links:{' '}
            {topologyState.disabled_links.length} · Runtime verified:{' '}
            {String(topologyState.snapshot_provenance.runtime_verified)}
          </p>
        </div>
      </div>

      <StateNotice
        kind="info"
        title="Session overlay boundary"
        message="Disabling or restoring links updates only your isolated PostgreSQL session overlay. It does not edit cnproject.pkt or verify live Cisco IOS connectivity."
      />

      {patchError && (
        <StateNotice kind="error" title="Could not update link" message={patchError} />
      )}

      {lastUpdate && <StateNotice kind="info" title="Overlay updated" message={lastUpdate} />}

      <ul className="link-control-list">
        {OPERATIONAL_LINKS.map((link) => {
          const isDisabled = disabledSet.has(link.id)
          const busy = busyLinkId === link.id
          const badge = toneForStatus(isDisabled ? 'disabled' : 'enabled')
          return (
            <li key={link.id} className="link-control-row">
              <div className="stack-xs min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <strong>{link.id}</strong>
                  <span>{link.label}</span>
                  {link.backup && <StatusBadge label="Backup OSPF 100" tone="warn" glyph="route" />}
                </div>
                <p className="meta-line">
                  {link.endpoints} · {link.note}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <StatusBadge
                  label={isDisabled ? 'Disabled' : 'Enabled'}
                  tone={badge.tone}
                  glyph={badge.glyph}
                />
                <button
                  type="button"
                  className={isDisabled ? 'btn-sm primary' : 'btn-sm'}
                  disabled={busyLinkId !== null}
                  aria-label={`${isDisabled ? 'Restore' : 'Disable'} ${link.id} ${link.label}`}
                  onClick={() => void toggleLink(link.id, !isDisabled)}
                >
                  {busy
                    ? isDisabled
                      ? 'Restoring…'
                      : 'Disabling…'
                    : isDisabled
                      ? 'Restore link'
                      : 'Disable link'}
                </button>
              </div>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
