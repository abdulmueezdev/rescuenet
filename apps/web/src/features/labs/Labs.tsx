import { useQuery } from '@tanstack/react-query'
import 'lenis/dist/lenis.css'
import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { usePageMeta } from '../../app/usePageMeta'
import { NotFoundPage } from '../../app/NotFoundPage'
import {
  describeApiError,
  getTopologyState,
  requestJson,
  topology,
  type Device,
} from '../../lib/api'
import { SessionGate } from '../session/SessionGate'
import { SessionBar } from '../session/SessionBar'
import { sKey, useSession } from '../session/SessionContext'
import { Hardware } from '../network/Hardware'
import { LinkControls } from '../network/LinkControls'
import { Player } from './Player'
import { historical, type Lesson } from './model'
import { useDesktopSmoothScroll } from './useDesktopSmoothScroll'

const labs: {
  id: string
  title: string
  question: string
  experiment: string
  takeaway: string
  color: string
  icon: Device['type']
  choices: Record<string, string>
}[] = [
  {
    id: 'vlan',
    experiment:
      'Compare staff to operations with staff to staff. Watch where the switch adds a VLAN tag.',
    takeaway:
      'A VLAN groups devices into a local network. Crossing into another VLAN needs a router.',
    title: 'VLAN switching',
    question: 'When does a frame need a router?',
    color: '#e9ccff',
    icon: 'Switch',
    choices: { cross: 'Staff → operations', same: 'Staff → staff' },
  },
  {
    id: 'dhcp',
    experiment:
      'Follow HStaff1 through Discover → Offer → Request → Acknowledge. Then choose a PC with DHCP off.',
    takeaway:
      'A client asks for an address before it has one. The server confirms the lease in the last reply.',
    title: 'DHCP DORA',
    question: 'How does a PC get its first address?',
    color: '#55db9c',
    icon: 'Pc',
    choices: { HStaff1: 'HStaff1' },
  },
  {
    id: 'dns-http',
    experiment:
      'Load the example website. Find the DNS answer, then watch the connection and HTTP request. Compare TCP DNS.',
    takeaway:
      'DNS finds the server address. HTTP asks that server for content. Access rules can treat their ports differently.',
    title: 'DNS & HTTP',
    question: 'What happens before the first GET?',
    color: '#4da2ff',
    icon: 'Server',
    choices: { web: 'Load www.rescuenet.com', 'tcp-dns': 'Try TCP DNS' },
  },
  {
    id: 'ftp-email',
    experiment:
      'Compare operations and staff FTP, then choose SMTP & POP3. Check which service accepts each connection.',
    takeaway:
      'FTP separates commands and file data. SMTP sends mail and POP3 retrieves it. Each connection has its own access check.',
    title: 'FTP & email',
    question: 'Who can open a file connection?',
    color: '#ffd731',
    icon: 'Server',
    choices: {
      operations: 'Operations FTP',
      staff: 'Staff FTP',
      mail: 'SMTP & POP3',
      passive: 'Passive FTP',
    },
  },
  {
    id: 'ospf',
    experiment:
      'Disable the selected uplink and recalculate. Compare the backup cost, disable the backup, then restore both links.',
    takeaway:
      'Dijkstra settles the cheapest known router. Relaxing an edge means lowering a tentative cost if the new path is cheaper. A backup can win when the preferred path disappears.',
    title: 'OSPF & failover',
    question: 'Which route wins after an uplink fails?',
    color: '#fb4903',
    icon: 'Router',
    choices: { hospital: 'HTTP → Hospital', fire: 'HTTP → Fire' },
  },
  {
    id: 'nat-acl',
    experiment:
      'Compare the two original addresses and translated ports. Then choose Staff ACL and Operations ACL and read the matched rule.',
    takeaway:
      'PAT uses ports to return replies to the right client behind a shared address. An access control list (ACL) decides which traffic passes.',
    title: 'NAT, PAT & ACL',
    question: 'How can two clients share an address?',
    color: '#dceeff',
    icon: 'Router',
    choices: { pat: 'Share one address', staff: 'Staff ACL', operations: 'Operations ACL' },
  },
]
type Lab = (typeof labs)[number]

export function Labs() {
  const { lesson } = useParams()
  const lab = labs.find((l) => l.id === lesson)
  useDesktopSmoothScroll(Boolean(lab))
  usePageMeta(
    lab?.title ?? 'Protocol labs',
    lab?.question ?? 'Explore six educational network simulations with step-by-step packet traces.',
  )
  if (lesson && !lab) return <NotFoundPage />
  if (lab)
    return (
      <div className="wrap pb-12">
        <div className="lab-heading">
          <Link className="inline-link" to="/labs">
            ← All labs
          </Link>
          <h1>{lab.title}</h1>
          <p>{lab.question}</p>
        </div>
        <SessionGate
          heading="Start a session to explore this lesson"
          description="Use the saved network with your own link settings. Playback leaves the simulation clock and incident history unchanged."
        >
          <Workbench key={lab.id} lab={lab} />
        </SessionGate>
      </div>
    )
  return (
    <section className="intro wrap">
      <h1>Protocol labs</h1>
      <p>
        Start with VLAN switching to follow a frame. Choose any lesson, then use Next to see why
        each step happens.
      </p>
      <ol className="lab-index">
        {labs.map((item, i) => (
          <li key={item.id}>
            <Link to={`/labs/${item.id}`}>
              <div style={{ background: item.color }}>
                <b>0{i + 1}</b>
                <svg viewBox="0 0 250 94" aria-hidden="true">
                  <path
                    d="M15 60H80L137 40H235"
                    fill="none"
                    stroke="black"
                    strokeDasharray="6 4"
                    strokeWidth="2"
                  />
                  <g transform="translate(58 56) scale(.68)">
                    <Hardware type={i % 2 ? 'Switch' : 'Pc'} color="#fff" />
                  </g>
                  <g transform="translate(175 41) scale(1.3)">
                    <Hardware type={item.icon} color={item.color} />
                  </g>
                  <g stroke="black" strokeWidth="2">
                    <rect x="98" y="38" width="25" height="17" rx="3" fill="white" />
                    <path d="M99 40l12 7 10 -7" fill="none" />
                  </g>
                </svg>
              </div>
              <h2>
                {item.title} <span aria-hidden="true">↗</span>
              </h2>
              <p>{item.question}</p>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  )
}

function Workbench({ lab }: { lab: Lab }) {
  const { session, handleAuthError, stale, invalidateSessionData } = useSession()
  const [scenario, choose] = useState(Object.keys(lab.choices)[0])
  const [response, setResponse] = useState<Lesson | null>(null)
  const [run, setRun] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const snapshot = useQuery({ queryKey: ['topology'], queryFn: topology })
  const overlay = useQuery({
    queryKey: sKey(session?.id, 'topology-state'),
    queryFn: ({ signal }) => getTopologyState(signal),
  })
  const token = session?.csrf_token
  const calculate = useCallback(
    async (input: string, signal?: AbortSignal) => {
      setError('')
      setLoading(true)
      try {
        const data = await requestJson<Lesson>(`labs/${lab.id}/trace`, {
          method: 'POST',
          body: { scenario: input },
          csrfToken: token,
          signal,
        })
        if (!signal?.aborted) {
          setResponse(data)
          setRun((x) => x + 1)
        }
      } catch (err) {
        if (!signal?.aborted && !handleAuthError(err)) setError(describeApiError(err))
      } finally {
        if (!signal?.aborted) setLoading(false)
      }
    },
    [lab.id, token, handleAuthError],
  )
  useEffect(() => {
    const controller = new AbortController()
    void calculate(scenario, controller.signal)
    return () => controller.abort()
  }, [calculate, scenario])
  useEffect(() => {
    if (overlay.error) handleAuthError(overlay.error)
  }, [overlay.error, handleAuthError])
  const state = overlay.data
  const previous =
    !!response &&
    historical(
      response,
      state?.topology_revision,
      state?.model_provenance.snapshot_sha256,
      !!stale || !!overlay.error || loading || response.scenario !== scenario,
    )
  async function retry() {
    if (loading) return
    if (snapshot.isError) void snapshot.refetch()
    await invalidateSessionData()
    await calculate(scenario)
  }
  const choices =
    lab.id === 'dhcp' && snapshot.data
      ? snapshot.data.nodes
          .filter((n) => n.type === 'Pc')
          .map((n) => [n.id, n.id + (n.ipv4?.dhcp_enabled ? '' : ' · DHCP off')])
      : Object.entries(lab.choices)
  const ospfRoute =
    lab.id === 'ospf'
      ? scenario === 'hospital'
        ? { label: 'Hospital', links: ['link-26', 'link-33'] as const }
        : { label: 'Fire', links: ['link-28', 'link-34'] as const }
      : null
  const problem = error || snapshot.error?.message || overlay.error?.message
  return (
    <div className={`lab-workbench${ospfRoute ? ' lab-workbench--ospf' : ''}`}>
      <div className="lesson-tools">
        <div className="field">
          <label htmlFor="scenario">Scenario</label>
          <select
            id="scenario"
            value={scenario}
            disabled={loading}
            onChange={(e) => choose(e.target.value)}
          >
            {choices.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </div>
        <p>
          <strong>Press Play or use Next.</strong> {lab.experiment}
        </p>
      </div>
      {loading && <p role="status">Calculating packet paths…</p>}
      {problem && (
        <p role="alert">
          {problem}{' '}
          <button type="button" onClick={() => void retry()}>
            Retry lesson
          </button>
        </p>
      )}
      {snapshot.data && response && (
        <div id="lab-player" className="lab-player-anchor">
          <Player
            key={run}
            trace={response}
            parameters={response.scenario}
            snapshot={snapshot.data}
            historical={previous}
            recalculate={() => void retry()}
          />
        </div>
      )}
      {lab.id === 'ospf' && state && (
        <LinkControls
          topologyState={state}
          priorityLinkIds={ospfRoute?.links}
          priorityLabel={ospfRoute?.label}
        />
      )}
      <p className="takeaway">
        <strong>Remember</strong> · {lab.takeaway}
      </p>
      <SessionBar />
    </div>
  )
}
