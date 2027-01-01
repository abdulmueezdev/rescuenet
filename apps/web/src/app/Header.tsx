import { useQuery } from '@tanstack/react-query'
import { Link, NavLink } from 'react-router'
import { health } from '../lib/api'

const navItems = [
  ['/', 'Home'],
  ['/command', 'Command center'],
  ['/network', 'Network'],
  ['/labs', 'Protocol labs'],
  ['/analytics', 'Analytics'],
] as const

function HealthStatus() {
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

export function Header() {
  return (
    <header>
      <div className="notice">
        Educational simulation · saved topology + ICMP reachability proxy · no real messages or
        native Packet Tracer traffic · Build V2-M00.5-R1
      </div>
      <div className="wrap masthead">
        <Link to="/" className="brand flex items-center gap-2">
          <img width="38" height="38" src="/mark.svg" alt="" />
          RescueNet
        </Link>
        <nav aria-label="Main">
          {navItems.map(([url, label]) => (
            <NavLink key={url} to={url} end={url === '/'}>
              {label}
            </NavLink>
          ))}
        </nav>
        <HealthStatus />
      </div>
    </header>
  )
}
