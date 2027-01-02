import { useRef, useState } from 'react'
import { Link } from 'react-router'
import { StateNotice } from '../../components/StateNotice'
import { StatusBadge, toneForStatus } from '../../components/StatusBadge'
import {
  ApiError,
  type Department,
  OPERATIONAL_LINKS,
  type TopologyState,
  describeApiError,
  patchTopologyLink,
} from '../../lib/api'
import { useSession } from '../session/SessionContext'

export function LinkControls({
  topologyState,
  departments,
  priorityLinkIds,
  priorityLabel,
  repairIncident,
}: {
  topologyState: TopologyState
  departments?: Department[]
  priorityLinkIds?: readonly string[]
  priorityLabel?: string
  repairIncident?: string
}) {
  const { session, command, commandBusy, handleAuthError, invalidateSessionData } = useSession()
  const repairPanel = useRef<HTMLElement>(null)
  const [busyLinkId, setBusyLinkId] = useState<string | null>(null)
  const [patchError, setPatchError] = useState<string | null>(null)
  const [lastUpdate, setLastUpdate] = useState<string | null>(null)

  const [previous, setPrevious] = useState<{ revision: number; teams: Department[] }>()
  const failovers =
    previous?.revision === topologyState.topology_revision
      ? (departments ?? []).flatMap((team) => {
          const before = previous.teams.find((item) => item.id === team.id)
          if (
            !before ||
            before.uses_backup ||
            before.route_cost === null ||
            !team.uses_backup ||
            team.route_cost === null ||
            team.reachability !== 'modeled_reachable'
          )
            return []
          return [
            `${team.display_name} · Primary path down. Backup path took over (cost ${before.route_cost} to ${team.route_cost}).`,
          ]
        })
      : []

  const disabledSet = new Set(topologyState.disabled_links)
  const priorityOrder = new Map(priorityLinkIds?.map((id, index) => [id, index]))
  const links = priorityLinkIds
    ? [...OPERATIONAL_LINKS].sort(
        (left, right) =>
          (priorityOrder.get(left.id) ?? Number.MAX_SAFE_INTEGER) -
          (priorityOrder.get(right.id) ?? Number.MAX_SAFE_INTEGER),
      )
    : OPERATIONAL_LINKS
  const priorityLinks = priorityLinkIds ? links.filter((link) => priorityOrder.has(link.id)) : []
  const remainingLinks = priorityLinkIds ? links.filter((link) => !priorityOrder.has(link.id)) : []

  async function toggleLink(linkId: string, nextDisabled: boolean) {
    if (!session || busyLinkId !== null || commandBusy) return
    setPatchError(null)
    setBusyLinkId(linkId)
    const body = { disabled: nextDisabled, expected_revision: topologyState.topology_revision }
    const slot = `topology:link:${linkId}:rev${topologyState.topology_revision}`
    try {
      const result = await command(slot, body, (key) =>
        patchTopologyLink(
          linkId,
          nextDisabled,
          topologyState.topology_revision,
          session.csrf_token,
          key,
        ),
      )
      if (repairIncident) {
        requestAnimationFrame(() =>
          repairPanel.current?.querySelector<HTMLElement>('button, a')?.focus(),
        )
        const restored = links.find((link) => link.id === linkId)
        setLastUpdate(`${restored?.label ?? linkId} restored.`)
        return
      }
      setPrevious({ revision: result.topology_revision, teams: departments ?? [] })
      setLastUpdate(
        `${result.link_id} ${result.disabled ? 'disabled' : 'restored'} at topology revision ${result.topology_revision}.`,
      )
    } catch (err) {
      if (handleAuthError(err)) return
      if (err instanceof ApiError && err.code === 'stale_revision') {
        await invalidateSessionData(true).catch(() => {})
        setPatchError('Topology revision changed. Check the latest link overlay.')
      } else {
        setPatchError(describeApiError(err))
      }
    } finally {
      setBusyLinkId(null)
    }
  }

  if (repairIncident) {
    // The session is authoritative even when the URL is stale or incomplete.
    const broken = links.filter((link) => disabledSet.has(link.id))
    return (
      <section
        ref={repairPanel}
        className="panel stack-md repair-panel"
        aria-labelledby="repair-heading"
      >
        <h2 id="repair-heading">Repair connections</h2>
        <p role="status">
          {lastUpdate &&
            `${lastUpdate} ${broken.length ? `${broken.length} left to restore. ` : ''}`}
          {broken.length
            ? 'Restore the cables below, then return to your incident to try sending again.'
            : 'All cables are connected. Return to your incident to try sending again.'}
        </p>
        {patchError && <StateNotice kind="error" title="Cable repair" message={patchError} />}
        {broken.length > 0 && (
          <ul className="stack-sm">
            {broken.map((link, index) => (
              <li key={link.id} className="link-control-row">
                <div>
                  <strong>{link.label}</strong>
                  <p>{link.purpose}</p>
                </div>
                <button
                  type="button"
                  className={index === 0 ? 'primary' : undefined}
                  aria-label={`Restore ${link.id} ${link.label}`}
                  aria-disabled={busyLinkId !== null || commandBusy}
                  onClick={() => void toggleLink(link.id, false)}
                >
                  {busyLinkId === link.id ? 'Restoring…' : 'Restore'}
                </button>
              </li>
            ))}
          </ul>
        )}
        <Link
          className={broken.length ? 'btn-link' : 'btn-link primary'}
          to={`/incidents/${repairIncident}`}
        >
          Back to incident
        </Link>
      </section>
    )
  }

  function renderLink(link: (typeof OPERATIONAL_LINKS)[number]) {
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
            className="btn-sm"
            aria-disabled={busyLinkId !== null || commandBusy}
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
  }

  return (
    <section
      className={`panel stack-md tabular-nums${priorityLinkIds ? ' lab-ospf-controls' : ''}`}
      aria-labelledby="link-controls-heading"
    >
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

      {priorityLabel && <p className="meta-line">{priorityLabel} route · Primary, then backup</p>}

      {priorityLinkIds ? (
        <>
          <ul className="link-control-list">{priorityLinks.map(renderLink)}</ul>
          {patchError && <StateNotice kind="error" title="Link update" message={patchError} />}
          {lastUpdate && <StateNotice kind="info" title="Overlay updated" message={lastUpdate} />}
          <details className="lab-link-boundary">
            <summary>Session overlay boundary</summary>
            <p>
              Disabling or restoring links updates only your isolated PostgreSQL session overlay. It
              does not edit cnproject.pkt or verify live Cisco IOS connectivity.
            </p>
          </details>
          <ul className="link-control-list">{remainingLinks.map(renderLink)}</ul>
        </>
      ) : (
        <>
          <StateNotice
            kind="info"
            title="Session overlay boundary"
            message="Disabling or restoring links updates only your isolated PostgreSQL session overlay. It does not edit cnproject.pkt or verify live Cisco IOS connectivity."
          />
          {patchError && <StateNotice kind="error" title="Link update" message={patchError} />}
          {lastUpdate && <StateNotice kind="info" title="Overlay updated" message={lastUpdate} />}
          {failovers.length > 0 && (
            <StateNotice
              kind="success"
              title="What changed"
              message={failovers[0]}
              items={failovers.slice(1)}
            />
          )}
          <ul className="link-control-list">{links.map(renderLink)}</ul>
        </>
      )}
    </section>
  )
}
