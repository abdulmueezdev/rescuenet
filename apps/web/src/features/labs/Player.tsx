import { useEffect, useMemo, useRef, useState } from 'react'
import type { Snapshot } from '../../lib/api'
import { Diagram } from '../network/Diagram'
import { useSession } from '../session/SessionContext'
import { move, type Walkthrough } from './model'

export function Player({
  trace,
  snapshot,
  historical,
  parameters,
  recalculate,
}: {
  trace: Walkthrough
  snapshot: Snapshot
  historical: boolean
  parameters: string
  recalculate: () => void
}) {
  const { session } = useSession()
  const [cursor, setCursor] = useState(0)
  const [cycle, setCycle] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [focused, setFocused] = useState(false)
  const [motion, setMotion] = useState(
    () => !matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  const root = useRef<HTMLElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const { steps } = trace
  const step = steps[cursor]
  const last = cursor === steps.length - 1
  const [visible, setVisible] = useState(true)
  const running = playing && !historical && visible
  const ids = useMemo(
    () => [...new Set(steps.filter((s) => !s.algorithm).flatMap((s) => s.nodes))],
    [steps],
  )
  const algorithm = step.algorithm
  const end = last && !running
  const currentCycle = useRef(0)
  const paused = useRef(false)
  function jump(n: number) {
    paused.current = false
    setPlaying(false)
    setCursor(move(cursor, n, steps.length))
  }
  function replay() {
    paused.current = false
    setCycle((x) => x + 1)
    setCursor(0)
    setPlaying(true)
  }
  function toggle() {
    if (playing) {
      paused.current = true
      setPlaying(false)
    } else if (last && !paused.current) replay()
    else {
      if (!paused.current) setCycle((x) => x + 1)
      paused.current = false
      setPlaying(true)
    }
  }
  useEffect(() => {
    if (historical) setPlaying(false)
  }, [historical])
  useEffect(() => {
    currentCycle.current = cycle
    if (!running) return
    const timer = window.setTimeout(() => {
      if (cycle !== currentCycle.current) return
      if (cursor === steps.length - 1) {
        paused.current = false
        setPlaying(false)
      } else setCursor(cursor + 1)
    }, 2400)
    return () => clearTimeout(timer)
  }, [running, cursor, steps.length, cycle])
  useEffect(() => {
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    const preference = () => {
      setMotion(!media.matches)
      setPlaying(false)
    }
    const visibility = () => {
      if (document.hidden) setPlaying(false)
    }
    const observer = new IntersectionObserver(([entry]) => {
      setVisible(entry.isIntersecting)
      if (!entry.isIntersecting) setPlaying(false)
    })
    if (stage.current) observer.observe(stage.current)
    document.addEventListener('visibilitychange', visibility)
    media.addEventListener('change', preference)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', visibility)
      media.removeEventListener('change', preference)
    }
  }, [])
  useEffect(() => {
    if (!focused) return
    const dialog = root.current
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const inactive: HTMLElement[] = []
    for (let current = dialog; current?.parentElement; current = current.parentElement) {
      for (const other of current.parentElement.children) {
        if (other instanceof HTMLElement && other !== current && !other.inert) {
          inactive.push(other)
          other.inert = true
        }
      }
    }
    dialog?.focus()
    return () => {
      document.body.style.overflow = previous
      for (const other of inactive) other.inert = false
    }
  }, [focused])
  const failed = ['blocked_by_acl', 'unreachable', 'unsupported', 'disabled'].includes(
    step.decision,
  )
  return (
    <section
      className={`player ${focused ? 'player-focus' : ''}`}
      ref={root}
      // biome-ignore lint/a11y/noNoninteractiveTabindex: focus scopes playback shortcuts to this region.
      tabIndex={0}
      aria-label="Trace playback"
      onKeyDown={(e) => {
        if (e.key === 'Escape') setFocused(false)
        if (
          e.altKey ||
          e.ctrlKey ||
          e.metaKey ||
          historical ||
          (e.target as HTMLElement).closest('select,input,textarea,summary,.diagram-scroll')
        )
          return
        if (e.key === 'ArrowRight') jump(1)
        else if (e.key === 'ArrowLeft') jump(-1)
        else if (e.key.toLowerCase() === 'r') replay()
        else if (e.key === ' ' && e.target === root.current) toggle()
        else return
        e.preventDefault()
      }}
    >
      <div className="player-top">
        <span>
          <strong>{historical ? 'Historical trace' : 'Current trace'}</strong> · {parameters} ·
          Revision {trace.topology_revision}
        </span>
        <button type="button" onClick={() => setFocused(!focused)}>
          {focused ? 'Exit focus' : 'Focus view'}
        </button>
      </div>
      {historical && (
        <div className="history" role="status">
          Playback paused. The inputs, session data or topology changed.{' '}
          <button type="button" onClick={recalculate}>
            Recalculate
          </button>
        </div>
      )}
      <div className="player-controls">
        {steps.length > 1 && (
          <fieldset className="step-strip" aria-label="Jump to a step">
            {steps.map((item, i) => (
              <button
                key={item.id}
                type="button"
                aria-label={`Step ${i + 1}: ${item.title}`}
                disabled={historical}
                aria-current={i === cursor ? 'step' : undefined}
                onClick={() => jump(i - cursor)}
              >
                {i + 1}
              </button>
            ))}
          </fieldset>
        )}
        <div className="player-controls-main">
          <div className="flex items-center gap-3">
            <strong>
              Step {cursor + 1} of {steps.length}
            </strong>
            <progress aria-label="Lesson progress" max={steps.length} value={cursor + 1} />
          </div>
          <div className="deck">
            <button type="button" disabled={!cursor || historical} onClick={() => jump(-1)}>
              Previous
            </button>
            <button type="button" className="primary" disabled={historical} onClick={toggle}>
              {running ? 'Pause' : 'Play'}
            </button>
            <button type="button" disabled={last || historical} onClick={() => jump(1)}>
              Next
            </button>
            <button type="button" disabled={historical} onClick={replay}>
              Replay
            </button>
          </div>
        </div>
        <p className="meta-line player-controls-help">
          {motion ? '' : 'Reduced motion · '}Focus playback for ← / → steps, Space to play or pause,
          R to replay.
        </p>
      </div>
      <div className="studio">
        <div className="projection">
          <div ref={stage}>
            <Diagram
              snapshot={snapshot}
              step={step}
              disabled={trace.disabled_links}
              ids={ids}
              playing={running && motion}
              cycle={cycle}
            />
          </div>
          {step.packet.Message && (
            <div className="sequence">
              {steps.map((s) => (
                <span key={s.id} aria-current={s.id === step.id ? 'step' : undefined}>
                  {s.packet.Message}
                </span>
              ))}
            </div>
          )}
          {algorithm && (
            <div className="distances">
              <h3>Tentative distances</h3>
              <p className="meta-line">Yellow dot · candidate edge. ∞ · no route found yet.</p>
              <div>
                {Object.entries(algorithm.tentative_distances).map(([node, distance]) => (
                  <span
                    key={node}
                    className={algorithm.settled_nodes.includes(node) ? 'settled' : ''}
                  >
                    {node}
                    <b>{distance ?? '∞'}</b>
                    {algorithm.settled_nodes.includes(node) ? 'Settled' : 'Tentative'}
                  </span>
                ))}
              </div>
              <p>
                Predecessor of {algorithm.examined_neighbor ?? algorithm.current_node} ·{' '}
                {algorithm.predecessor ?? 'None'}
              </p>
            </div>
          )}
          {trace.mappings.length > 0 && (
            <div className="pat-panel">
              <h3>Synthetic PAT table</h3>
              <p className="meta-line">
                Inside locals share the outside G0/2 address; unique translated ports distinguish
                flows.
              </p>
              {(() => {
                const translatedCount = steps
                  .slice(0, cursor + 1)
                  .filter((s) => s.decision === 'translate').length
                const visibleMappings = trace.mappings.slice(0, translatedCount)
                if (visibleMappings.length === 0) {
                  return (
                    <p className="meta-line">
                      No synthetic PAT entries yet. Advance to CentralRouter G0/2 overload.
                    </p>
                  )
                }
                return (
                  <div className="table-scroll">
                    <table className="data-table data-table-responsive pat-table">
                      <thead>
                        <tr>
                          <th scope="col">Client</th>
                          <th scope="col">Inside local</th>
                          <th scope="col">Inside global</th>
                          <th scope="col">TCP peer</th>
                          <th scope="col">Flow</th>
                        </tr>
                      </thead>
                      <tbody className="tabular-nums">
                        {visibleMappings.map((m) => {
                          const client =
                            steps.find(
                              (s) =>
                                s.decision === 'inside' &&
                                s.packet.TCP?.startsWith(m['Inside local']),
                            )?.nodes[0] ?? 'Client'
                          const active = step.packet['Inside global'] === m['Inside global']
                          const sep = m['Inside global'].lastIndexOf(':')
                          const globalHost =
                            sep >= 0 ? m['Inside global'].slice(0, sep) : m['Inside global']
                          const globalPort = sep >= 0 ? m['Inside global'].slice(sep + 1) : ''
                          const stateLabel = active
                            ? step.decision === 'translate'
                              ? 'Overload added'
                              : step.decision === 'lookup'
                                ? 'Matched reply'
                                : step.decision === 'reverse'
                                  ? 'Reversed to client'
                                  : 'Active'
                            : 'Active'
                          return (
                            <tr
                              key={m['Inside local']}
                              className={active ? 'pat-row-active' : undefined}
                            >
                              <td data-label="Client">
                                <strong>{client}</strong>
                              </td>
                              <td data-label="Inside local">{m['Inside local']}</td>
                              <td data-label="Inside global">
                                {globalPort ? (
                                  <>
                                    {globalHost}:<strong>{globalPort}</strong>
                                  </>
                                ) : (
                                  m['Inside global']
                                )}
                              </td>
                              <td data-label="TCP peer">{m['TCP peer']}</td>
                              <td data-label="Flow">{stateLabel}</td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )
              })()}
            </div>
          )}
        </div>
        <aside className="insight">
          <div aria-live="polite" aria-atomic="true">
            <span className={`decision ${failed ? 'halt' : ''}`}>
              {step.decision.replaceAll('_', ' ')}
            </span>
            <h2>{step.title}</h2>
            <p>{step.explanation}</p>
            <h3>What changed</h3>
            <p>{step.changed}</p>
          </div>
          <h3>{algorithm ? 'Routing decision' : 'Packet & frame'}</h3>
          <dl>
            {Object.entries(step.packet).map(([key, value]) => (
              <div key={key}>
                <dt>{key}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <h3>{failed ? 'Decision point' : 'Highlighted path'}</h3>
          {end && trace.logical_route.length > 0 && (
            <p>
              <strong>Router path</strong> · {trace.logical_route.join(' → ')}
            </p>
          )}
          <p>{step.nodes.join(' → ')}</p>
          <p className="meta-line">{step.links.join(' · ') || 'No link traversed'}</p>
          {end && (
            <p className="finish">
              <strong>Outcome · {trace.outcome.replaceAll('_', ' ')}</strong>
              <br />
              {trace.summary}
            </p>
          )}
        </aside>
      </div>
      <details className="model-note">
        <summary>
          Model &amp; limits · Session {session?.id.slice(0, 8)} · Snapshot{' '}
          {trace.model_provenance.snapshot_sha256.slice(0, 10)}
        </summary>
        <p>
          {trace.model_provenance.snapshot_source} · SHA-256{' '}
          {trace.model_provenance.snapshot_sha256}
        </p>
        <p>Disabled links · {trace.disabled_links.join(', ') || 'None'}</p>
        {trace.model_assumptions.map((note) => (
          <p key={note}>{note}</p>
        ))}
      </details>
    </section>
  )
}
