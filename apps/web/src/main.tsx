import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, NavLink, useLocation } from 'react-router'
import { health, sites, topology, vlans } from './api'
import { DepartmentIcon } from './DepartmentIcon'
import './styles.css'

const pages = new Map([
  ['/', 'Home'],
  ['/command', 'Command center'],
  ['/network', 'Network'],
  ['/labs', 'Protocol labs'],
  ['/analytics', 'Analytics'],
])

function Health() {
  const query = useQuery({ queryKey: ['health'], queryFn: health })
  return (
    <div className="health flex items-center gap-2" role="status" aria-label="API health">
      {query.isFetching ? (
        'Checking API…'
      ) : query.isError ? (
        <>
          API unavailable{' '}
          <button type="button" onClick={() => query.refetch()}>
            Retry
          </button>
        </>
      ) : (
        <>
          <svg
            width="20"
            height="20"
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          >
            <path d="M1 12h6l4-9 4 18 3-9h5" />
          </svg>{' '}
          API online
        </>
      )}
    </div>
  )
}

function Header() {
  return (
    <header>
      <div className="notice">Educational simulation only · No real emergency dispatch</div>
      <div className="wrap masthead">
        <Link to="/" className="brand flex items-center gap-2">
          <img width="38" height="38" src="/mark.svg" alt="" />
          RescueNet
        </Link>
        <nav aria-label="Main">
          {Array.from(pages, ([url, label]) => (
            <NavLink key={url} to={url}>
              {label}
            </NavLink>
          ))}
        </nav>
        <Health />
      </div>
    </header>
  )
}

function Home() {
  return (
    <section className="hero">
      <img className="beacon" src="/beacon.svg" alt="" />
      <img className="cable" src="/cable.svg" alt="" />
      <svg
        className="spark"
        aria-hidden="true"
        viewBox="0 0 92 92"
        stroke="black"
        strokeWidth="3"
        strokeLinejoin="round"
      >
        <path fill="#ffd731" d="M46 3Q50 42 89 46Q50 50 46 89Q42 50 3 46Q42 42 46 3Z" />
      </svg>
      <h1>RescueNet</h1>
      <p className="text-balance">
        Explore the network connecting hospital, police, fire and rescue teams.
      </p>
      <div className="actions flex flex-wrap justify-center gap-3">
        <Link className="pill primary" to="/command">
          Open command center <span aria-hidden="true">↗</span>
        </Link>
        <Link className="pill" to="/network">
          View network
        </Link>
      </div>
    </section>
  )
}

function Inventory({ network }: { network: boolean }) {
  const query = useQuery({ queryKey: ['topology'], queryFn: topology })
  if (query.isPending)
    return (
      <p className="wrap py-12" role="status">
        Loading the saved network…
      </p>
    )
  if (query.isError)
    return (
      <div className="wrap py-12" role="alert">
        Couldn’t load the saved network.{' '}
        <button type="button" onClick={() => query.refetch()}>
          Retry
        </button>
      </div>
    )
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
      {network && (
        <div className="inventory-list">
          <h2>Saved inventory</h2>
          <p>Device filters and packet tracing are planned.</p>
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

function App() {
  const { pathname } = useLocation()
  const path = pathname.replace(/\/+$/, '') || '/'
  const name = pages.get(path) ?? 'Page not found'
  const main = useRef<HTMLElement>(null)
  const previousPage = useRef(name)
  const home = path === '/'
  const network = path === '/network'
  const command = path === '/command'
  useEffect(() => {
    document.title = `${name} | RescueNet`
    if (name === previousPage.current) return
    previousPage.current = name
    main.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [name])
  return (
    <div className="min-h-dvh">
      <a className="skip" href="#content">
        Skip to content
      </a>
      <Header />
      <main id="content" tabIndex={-1} ref={main}>
        {home ? (
          <Home />
        ) : (
          <section className="intro wrap">
            <h1 className="text-balance">{name}</h1>
            <p className="text-pretty">
              {command
                ? 'Incident reporting and dispatch are planned. You can review the saved network now.'
                : network
                  ? 'Read-only inventory from the saved network file.'
                  : path === '/labs'
                    ? 'Step-by-step lessons on VLANs, DHCP, DNS and routing are planned.'
                    : path === '/analytics'
                      ? 'Incident and resource reports are planned. No simulation data is available yet.'
                      : 'This page doesn’t exist.'}
            </p>
            {!network && (
              <Link className="pill primary" to="/network">
                View network
              </Link>
            )}
          </section>
        )}
        {(home || network || command) && (
          <div className="paper">
            <Inventory network={network} />
          </div>
        )}
      </main>
    </div>
  )
}

const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 0 } } })
const root = document.getElementById('root')
if (root)
  createRoot(root).render(
    <QueryClientProvider client={client}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>,
  )
