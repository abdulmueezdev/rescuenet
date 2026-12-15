import { Link } from 'react-router'
import { usePageMeta } from '../../app/usePageMeta'
import { DepartmentInventory } from '../departments/DepartmentInventory'

export function HomePage() {
  usePageMeta(
    'Home',
    'Explore a saved Cisco Packet Tracer network connecting four emergency departments in a classroom simulation.',
  )
  return (
    <>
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
      <div className="paper">
        <DepartmentInventory showInventory={false} />
      </div>
    </>
  )
}
