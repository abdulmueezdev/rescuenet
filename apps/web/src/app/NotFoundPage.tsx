import { Link } from 'react-router'
import { usePageMeta } from './usePageMeta'

export function NotFoundPage() {
  usePageMeta('Page not found', 'This RescueNet route does not exist.')
  return (
    <section className="intro wrap">
      <h1 className="text-balance">Page not found</h1>
      <p className="text-pretty">This page doesn’t exist.</p>
      <div className="flex flex-wrap gap-3 mt-6">
        <Link className="pill primary" to="/command">
          Open command center
        </Link>
        <Link className="pill" to="/">
          Return home
        </Link>
      </div>
    </section>
  )
}
