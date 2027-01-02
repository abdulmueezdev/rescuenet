import { useEffect, useLayoutEffect, useId, useMemo, useRef, useState } from 'react'
import { type DepartmentId, type IncidentStatus, type Severity, type Snapshot, sites } from '../../lib/api'
import type { Step } from '../labs/model'
import { Hardware } from './Hardware'

type Point = [number, number]
type Layout = Record<string, Point>
const grid: Layout = {
  CentralSwitch: [600, 179],
  CentralRouter: [600, 324],
  SSwitch: [540, 445],
  ISP: [694, 396],
  Internet: [752, 472],
  DNS: [433, 566],
  HTTP: [543, 566],
  FTP: [657, 566],
  EMAIL: [767, 566],
}
const groups = sites.map(({ id, name, color }, i) => {
  const right = i >= 2,
    x = right ? 1160 : 40,
    y = i % 2 ? 460 : 145,
    dir = right ? -1 : 1,
    prefix = id[0]
  grid[id] = [x + dir * 292, y]
  grid[`${prefix}Switch`] = [x + dir * 158, y]
  for (const [j, suffix] of ['Staff1', 'Staff2', 'Op1', 'Op2'].entries())
    grid[prefix + suffix] = [x + dir * 30, y + j * 79 - 113]
  return { name, color, x: right ? 811 : 10, y: y - 140, prefix }
})
// Keep related endpoints fixed when a reply reverses direction.
function lessonLayout(
  ids: string[],
  narrow: boolean,
  algorithm: boolean,
): [Layout, number, number] {
  if (algorithm) {
    return [
      {
        CentralRouter: [315, 58],
        CentralSwitch: [315, 192],
        HRouter: [88, 105],
        PRouter: [88, 300],
        FRouter: [542, 105],
        RRouter: [542, 300],
      },
      630,
      370,
    ]
  }
  if (
    ids.length === 4 &&
    ids.includes('HStaff1') &&
    ids.includes('HOp1') &&
    ids.includes('HRouter')
  ) {
    return [
      { HStaff1: [67, 203], HSwitch: [238, 203], HOp1: [409, 203], HRouter: [238, 56] },
      476,
      266,
    ]
  }
  const layout: Layout = {}
  const columns = narrow ? Math.min(3, ids.length) : Math.min(5, ids.length)
  const rows = Math.ceil(ids.length / columns)
  const width = columns * 144
  ids.forEach((id, i) => {
    const row = Math.floor(i / columns),
      index = i % columns
    layout[id] = [
      72 + 144 * (row % 2 ? columns - 1 - index : index),
      rows === 1 ? 110 : 65 + row * 135,
    ]
  })
  // Branches fan out at the switch. Do not draw a cable through a sibling host.
  if (layout.DNS && layout.HTTP && layout.SSwitch && ids.length === 8) {
    const [x, y] = layout.SSwitch
    if (narrow) {
      layout.DNS = [x, y + 138]
      layout.HTTP = [x + 175, y + 138]
    } else {
      layout.DNS = [x - 166, y - 52]
      layout.HTTP = [x - 166, y + 52]
      return [layout, width, 310]
    }
  }
  if (layout.Internet && layout.HOp1 && layout.HStaff1 && ids.length === 8) {
    layout.HOp1 = narrow ? [72, 202] : [72, 200]
    if (narrow) {
      layout.CentralRouter = [360, 202]
      layout.CentralSwitch = [218, 202]
      layout.ISP = [360, 336]
      layout.Internet = [208, 336]
    } else {
      layout.Internet = [466, 200]
    }
  }
  return [layout, width, rows === 1 ? 224 : rows * 135 + 12]
}

function Marker({
  points,
  speed,
  motionAllowed,
  playing,
  stop,
  algorithm,
}: {
  points: Point[]
  speed: number
  motionAllowed: boolean
  playing: boolean
  stop: boolean
  algorithm: boolean
}) {
  const ref = useRef<SVGGElement>(null)
  const position = useRef<number | null>(null)
  const data = points.map(([x, y]) => `translate(${x}px,${y}px)`).join('|')
  useLayoutEffect(() => {
    const node = ref.current
    if (!node || stop || !motionAllowed || !data.includes('|')) return
    const frames = data.split('|').map((transform) => ({ transform }))
    const duration = 1900
    const packet = node.animate(frames, { duration, fill: 'both' })
    const animations = [packet]
    // Equal time per hop, including return trips over the same cable.
    const hop = duration / (frames.length - 1)
    node.ownerSVGElement?.querySelectorAll('[data-progress]').forEach((line, i) => {
      animations.push(
        line.animate([{ strokeDashoffset: '1' }, { strokeDashoffset: '0' }], {
          duration: hop,
          delay: hop * i,
          fill: 'both',
        }),
      )
    })
    for (const a of animations) {
      a.playbackRate = speed
      a.currentTime = position.current ?? (playing ? 0 : duration)
      if (!playing) a.pause()
    }
    return () => {
      position.current = Number(packet.currentTime)
      for (const a of animations) a.cancel()
    }
  }, [data, playing, motionAllowed, speed, stop])
  if (!points.length) return null
  const [x, y] = points[points.length - 1]
  return (
    <g
      ref={ref}
      transform={`translate(${x} ${y})`}
      data-marker={stop ? 'stop' : algorithm ? 'candidate' : 'packet'}
      stroke="black"
      strokeWidth="2"
    >
      {algorithm ? (
        <circle cy="-22" r="8" fill="#ffd731" />
      ) : stop ? (
        <>
          <circle cy="-21" r="16" fill="#fb4903" />
          <path d="M-6 -27l12 12m0 -12 -12 12" strokeWidth="4" />
        </>
      ) : (
        <>
          <rect x="-17" y="-23" width="34" height="23" rx="4" fill="#ffd731" />
          <path d="M-16 -21 0 -9 16 -21" fill="none" />
        </>
      )}
    </g>
  )
}

export function Diagram({
  snapshot,
  disabled,
  step,
  playing = false,
  speed = 1,
  motionAllowed = false,
  cycle = 0,
  selected,
  onSelect,
  group = '',
  ids,
  route = [],
  incidentMarker,
  departmentMarkers = [],
}: {
  snapshot: Snapshot
  disabled: string[]
  step?: Step
  playing?: boolean
  speed?: number
  motionAllowed?: boolean
  cycle?: number
  selected?: string
  onSelect?: (id: string) => void
  group?: string
  ids?: string[]
  route?: string[]
  incidentMarker?: { site: DepartmentId; severity: Severity; status: IncidentStatus }
  departmentMarkers?: {
    id: DepartmentId
    required: boolean
    notificationStatus?: string
    reachability?: string
    available?: number
    capacity?: number
    reserved?: number
    responding?: boolean
  }[]
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [zoom, setZoom] = useState(1)
  const [narrow, setNarrow] = useState(false)
  const pattern = useId()
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setNarrow(entry.contentRect.width < 510))
    if (ref.current) observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])
  const [layout, width, height] = useMemo((): [Layout, number, number] => {
    if (ids) return lessonLayout(ids, narrow, Boolean(step?.algorithm))
    const layout = { ...grid }
    snapshot.nodes
      .filter((n) => n.type === 'Power Distribution Device')
      .forEach((node, i) => {
        layout[node.id] = [475 + 125 * i, 52]
      })
    if (group && narrow) {
      const prefix = sites.find((s) => s.name === group)?.id[0]
      const local: Layout = { CentralSwitch: [232, 55] }
      if (prefix) {
        local[`${prefix}Router`] = [232, 185]
        local[`${prefix}Switch`] = [232, 312]
        for (const [i, suffix] of ['Staff1', 'Staff2', 'Op1', 'Op2'].entries())
          local[prefix + suffix] = [57 + 116 * i, 452]
      }
      return [local, 464, 505]
    }
    if (group)
      for (const item of groups)
        if (item.name !== group)
          for (const id of Object.keys(layout))
            if (id.startsWith(item.prefix) && /^(H|P|F|R)(Staff|Op|Switch|Router)/.test(id))
              delete layout[id]
    return [layout, 1200, 640]
  }, [snapshot, ids, group, narrow, step?.algorithm])
  const stopped =
    !!step && ['blocked_by_acl', 'unreachable', 'unsupported', 'disabled'].includes(step.decision)
  const path = step?.nodes.filter((n) => layout[n]) ?? []
  const motion = path.map((n) => layout[n])
  const links = snapshot.links.filter((l) => layout[l.source] && layout[l.target])
  function fit() {
    setZoom(1)
    ref.current?.scrollTo(0, 0)
  }
  function pan(dx: number, dy: number) {
    ref.current?.scrollBy(dx, dy)
  }
  return (
    <div className="diagram">
      <div className="canvas-bar">
        <div className="keyline">
          <span>Primary</span>
          <span>Backup</span>
          <span>Active</span>
          <span>× Disabled</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            aria-label="Zoom out"
            disabled={zoom === 1}
            onClick={() => setZoom(zoom - 0.5)}
          >
            −
          </button>
          <button type="button" onClick={fit}>
            Fit diagram
          </button>
          <button
            type="button"
            aria-label="Zoom in"
            disabled={zoom >= 4}
            onClick={() => setZoom(zoom + 0.5)}
          >
            +
          </button>
        </div>
      </div>
      <section ref={ref} className="diagram-scroll" aria-label="Scrollable network diagram">
        <svg
          width={`${zoom * 100}%`}
          style={{ maxWidth: 'none' }}
          viewBox={`-6 -6 ${width + 12} ${height + 12}`}
          preserveAspectRatio="xMidYMid meet"
          role={onSelect ? 'group' : 'img'}
          aria-label={
            step
              ? `${step.title} · ${step.nodes.join(' to ')}`
              : 'Saved network devices and physical links'
          }
        >
          <defs>
            <pattern id={pattern} width="24" height="24" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="1.35" fill="#aac3dc" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#${pattern})`} />
          {!ids &&
            !(group && narrow) &&
            groups.map(
              (g) =>
                (!group || group === g.name) && (
                  <g key={g.name}>
                    <rect
                      x={g.x}
                      y={g.y}
                      width="379"
                      height="308"
                      rx="24"
                      fill={g.color}
                      fillOpacity=".38"
                      stroke="black"
                    />
                    <text
                      x={g.x + 190}
                      y={g.y + 31}
                      fontSize="21"
                      fontWeight="850"
                      textAnchor="middle"
                    >
                      {g.name}
                    </text>
                  </g>
                ),
            )}
          {step?.packet.Frame && layout.HOp1 && (
            <>
              <rect x="5" y={height - 105} width="122" height="96" rx="16" fill="#e9ccff" />
              <rect
                x={width - 127}
                y={height - 105}
                width="122"
                height="96"
                rx="16"
                fill={layout.HOp1 ? '#55db9c' : '#e9ccff'}
              />
              <text x="12" y="27" fontSize="15" fontWeight="800">
                VLAN {step.packet.VLAN} · {step.packet.Frame}
              </text>
            </>
          )}
          {links.map((link) => {
            const [x1, y1] = layout[link.source],
              [x2, y2] = layout[link.target]
            const down = disabled.includes(link.id)
            const active = step?.links.includes(link.id) || route.includes(link.id)
            const hop = step?.links.indexOf(link.id) ?? -1
            const reverse = hop >= 0 && path[hop] === link.target
            const angle = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI + (reverse ? 180 : 0)
            const vertical = Math.abs(y1 - y2) > Math.abs(x1 - x2)
            return (
              <g key={link.id} data-link={link.id}>
                <title>
                  {link.id} · {link.source} {link.source_port} to {link.target} {link.target_port}
                </title>
                <line
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke={down ? '#b73000' : active ? '#5c4ade' : '#222'}
                  strokeWidth={active ? 6 : down ? 4 : 2}
                  strokeDasharray={down ? '3 9' : link.backup ? '10 6' : undefined}
                />
                {active && step && !stopped && !down && (
                  <path
                    d="M-9 -9 10 0 -9 9Z"
                    fill="#5c4ade"
                    transform={`translate(${(x1 + x2) / 2} ${(y1 + y2) / 2}) rotate(${angle})`}
                  />
                )}
                {(down || link.backup || active) && (
                  <g
                    transform={`translate(${(x1 + x2) / 2 + (ids && vertical ? 37 : 0)} ${(y1 + y2) / 2 - (ids && !vertical ? 22 : 0)})`}
                  >
                    <rect
                      x="-33"
                      y="-11"
                      width="66"
                      height="22"
                      fill={down ? '#fb4903' : link.backup ? '#ffd731' : 'white'}
                      rx="7"
                      stroke="black"
                    />
                    <text fontSize="13" fontWeight="800" y="5" textAnchor="middle">
                      {down ? '× ' : ''}
                      {link.id}
                    </text>
                  </g>
                )}
              </g>
            )
          })}
          {step &&
            !stopped &&
            !step.algorithm &&
            path.slice(1).map((id, i) => {
              const link = links.find((l) => l.id === step.links[i])
              if (
                !link ||
                disabled.includes(link.id) ||
                !(
                  (link.source === path[i] && link.target === id) ||
                  (link.target === path[i] && link.source === id)
                )
              )
                return null
              return (
                <line
                  key={`${link.id}-${id}`}
                  data-progress={link.id}
                  x1={motion[i][0]}
                  y1={motion[i][1]}
                  x2={layout[id][0]}
                  y2={layout[id][1]}
                  pathLength={1}
                  strokeDasharray="1"
                  stroke="#ffd731"
                  strokeWidth="4"
                  pointerEvents="none"
                />
              )
            })}
          {snapshot.nodes.map((device) => {
            const point = layout[device.id]
            if (!point) return null
            const distance = step?.algorithm?.tentative_distances[device.id]
            const hot = path.includes(device.id) || selected === device.id
            const color = device.id.includes('Staff')
              ? '#e9ccff'
              : device.id.includes('Op')
                ? '#55db9c'
                : device.type === 'Router'
                  ? '#4da2ff'
                  : device.type === 'Server'
                    ? '#ffd731'
                    : '#fff'
            const name =
              device.type === 'Power Distribution Device'
                ? `Power ${device.id.slice(-1)}`
                : device.id
            const department = sites.find((site) => site.id === device.id)
            const departmentId = department?.name.toLowerCase() as DepartmentId | undefined
            const departmentMarker = departmentMarkers.find((item) => item.id === departmentId)
            const isIncidentLocation = Boolean(departmentId && incidentMarker?.site === departmentId)
            const badge = isIncidentLocation && incidentMarker
              ? `${incidentMarker.severity} · ${incidentMarker.status}`.toUpperCase()
              : ''
            const badgeWidth = badge.length * 7.5 + 12
            return (
              // biome-ignore lint/a11y/noStaticElementInteractions: only selectable nodes have button semantics and keyboard handlers.
              <g
                key={device.id}
                data-node={device.id}
                transform={`translate(${point.join(' ')})`}
                className={onSelect ? 'equipment' : ''}
                role={onSelect ? 'button' : undefined}
                tabIndex={onSelect ? 0 : undefined}
                aria-label={onSelect ? `Inspect ${name}` : undefined}
                onClick={onSelect ? () => onSelect(device.id) : undefined}
                onKeyDown={
                  onSelect
                    ? (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault()
                          onSelect(device.id)
                        }
                      }
                    : undefined
                }
              >
                <rect
                  className="node-ring"
                  x="-47"
                  y="-32"
                  width="94"
                  height="74"
                  rx="18"
                  fill={hot ? '#fff' : 'transparent'}
                  stroke={hot ? '#5c4ade' : 'transparent'}
                  strokeWidth="3"
                />
                {distance !== undefined && (
                  <g transform="translate(48 -20)">
                    <circle
                      r="19"
                      stroke="black"
                      fill={step?.algorithm?.settled_nodes.includes(device.id) ? '#55db9c' : '#fff'}
                    />
                    <text y="5" fontSize="16" fontWeight="800" textAnchor="middle">
                      {distance ?? '∞'}
                    </text>
                  </g>
                )}
                <g transform="scale(.86)">
                  <Hardware type={device.type} color={color} />
                </g>
                <text
                  y={device.type === 'Pc' ? 32 : 36}
                  textAnchor="middle"
                  fontWeight="800"
                  fontSize={name.length > 11 ? 11.5 : name.length > 9 ? 13 : 15}
                  stroke="white"
                  paintOrder="stroke"
                  strokeWidth="4"
                >
                  {name}
                </text>
                {badge && (
                  <g transform="translate(0 -54)">
                    <rect x={-badgeWidth / 2} width={badgeWidth} height="19" rx="8" fill="#a72b00" stroke="black" />
                    <text x="0" y="13" textAnchor="middle" fontSize="10" fontWeight="900" fill="white">
                      {badge}
                    </text>
                  </g>
                )}
                {departmentMarker && (
                  <g transform="translate(48 -30)">
                    <circle
                      r="9"
                      fill={departmentMarker.required ? '#ffd731' : '#fff'}
                      stroke={departmentMarker.reachability === 'modeled_unreachable' ? '#b73000' : '#111'}
                      strokeWidth={departmentMarker.required ? 3 : 1.5}
                    />
                    <text x="13" y="-3" fontSize="10" fontWeight="850">
                      {departmentMarker.required ? 'REQUIRED' : 'DEPT'} · {departmentMarker.notificationStatus ?? 'waiting'}
                    </text>
                    {departmentMarker.reserved !== undefined && departmentMarker.reserved > 0 && (
                      <text x="13" y="10" fontSize="9" fontWeight="700">
                        {departmentMarker.reserved} reserved · {departmentMarker.responding ? 'responding' : `${departmentMarker.available ?? 0} free`}
                      </text>
                    )}
                  </g>
                )}
              </g>
            )
          })}
          {step && (!step.algorithm || step.links.length > 0) && (
            <Marker
              key={`${step.id}-${cycle}`}
              speed={speed}
              motionAllowed={motionAllowed}
              points={stopped && step.decision === 'unreachable' ? motion.slice(0, 1) : motion}
              playing={playing}
              stop={stopped}
              algorithm={!!step.algorithm}
            />
          )}
        </svg>
      </section>
      {zoom > 1 && (
        <div className="canvas-bar">
          <span>{zoom * 100}%</span>
          <div className="flex gap-2">
            {(
              [
                ['Left', -160, 0],
                ['Up', 0, -120],
                ['Down', 0, 120],
                ['Right', 160, 0],
              ] as const
            ).map(([name, x, y]) => (
              <button key={name} type="button" aria-label={`Pan ${name}`} onClick={() => pan(x, y)}>
                {name}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
