import { Link } from 'react-router'
import { usePageMeta } from '../../app/usePageMeta'
import { TermChipRow } from '../../components/TermChip'
import { PRIMARY_GLOSSARY_KEYS } from '../../lib/glossary'
import { DepartmentInventory } from '../departments/DepartmentInventory'
import { FirstRunWalkthrough } from '../onboarding/FirstRunWalkthrough'
import { GUIDED_PATHS } from './guidedPaths'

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
          <Link className="pill primary" to="/command?intent=report">
            Report an emergency →
          </Link>
          <Link className="pill btn-secondary" to="/command">
            Open command center <span aria-hidden="true">↗</span>
          </Link>
          <Link className="pill btn-secondary" to="/network">
            View network
          </Link>
        </div>
      </section>
      <div className="paper">
        <div className="home-paper-top">
          <FirstRunWalkthrough />
        </div>
        <section className="guided-paths wrap" aria-labelledby="guided-paths-heading">
          <div className="guided-paths-head">
            <div>
              <h2 id="guided-paths-heading">Start with a guided path</h2>
              <p className="meta-line">Pick one task to begin. No documentation needed.</p>
            </div>
            <TermChipRow terms={PRIMARY_GLOSSARY_KEYS} />
          </div>
          <ul className="guided-path-grid">
            {GUIDED_PATHS.map((path) => (
              <li key={path.id} className="guided-path-card">
                <div className="guided-path-band" style={{ backgroundColor: path.accent }}>
                  <span className="guided-path-num">{path.number}</span>
                  <div className="guided-path-pills tabular-nums">
                    <span className="guided-path-pill">{path.steps}</span>
                    <span className="guided-path-pill">{path.minutes}</span>
                    <span className="guided-path-pill">{path.level}</span>
                  </div>
                </div>
                <div className="guided-path-body">
                  <h3>{path.title}</h3>
                  <p className="guided-path-copy text-pretty">{path.summary}</p>
                  <div className="guided-path-action">
                    <Link className="pill guided-path-cta" to={path.to}>
                      {path.ctaLabel}
                    </Link>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
        <DepartmentInventory showInventory={false} />
      </div>
    </>
  )
}
