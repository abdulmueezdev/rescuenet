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
          Run a practice emergency or trace a packet between the four response teams.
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
        <section className="home-walkthroughs wrap" aria-labelledby="walkthroughs-heading">
          <div className="home-walkthroughs-intro">
            <h2 id="walkthroughs-heading">Choose a walkthrough</h2>
            <p>
              Follow the same saved department network through response, routing and protocol labs.
            </p>
          </div>
          <ul className="home-walkthrough-list">
            <li>
              <Link to="/command">
                <span className="walkthrough-label">Emergency management</span>
                <strong>Coordinate response</strong>
                <span>Report incidents, dispatch teams and allocate equipment.</span>
                <span className="walkthrough-arrow" aria-hidden="true">
                  ↗
                </span>
              </Link>
            </li>
            <li>
              <Link to="/network">
                <span className="walkthrough-label">Interactive topology</span>
                <strong>Explore the network</strong>
                <span>Inspect devices, departments and modeled routes.</span>
                <span className="walkthrough-arrow" aria-hidden="true">
                  ↗
                </span>
              </Link>
            </li>
            <li>
              <Link to="/labs/ospf">
                <span className="walkthrough-label">Network failover</span>
                <strong>Practice a link failure</strong>
                <span>Follow OSPF as it selects a backup route.</span>
                <span className="walkthrough-arrow" aria-hidden="true">
                  ↗
                </span>
              </Link>
            </li>
            <li>
              <Link to="/labs">
                <span className="walkthrough-label">Protocol laboratories</span>
                <strong>Trace a packet</strong>
                <span>Step through switching, addressing and access rules.</span>
                <span className="walkthrough-arrow" aria-hidden="true">
                  ↗
                </span>
              </Link>
            </li>
            <li>
              <Link to="/analytics">
                <span className="walkthrough-label">Session analytics</span>
                <strong>Review the results</strong>
                <span>Compare simulated response times and pool availability.</span>
                <span className="walkthrough-arrow" aria-hidden="true">
                  ↗
                </span>
              </Link>
            </li>
          </ul>
        </section>
      </div>
    </>
  )
}
