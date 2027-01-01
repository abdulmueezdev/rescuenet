import { useEffect, useRef } from 'react'
import { Route, Routes, useLocation } from 'react-router'
import { AnalyticsPage } from '../features/analytics/AnalyticsPage'
import { HomePage } from '../features/home/HomePage'
import { CommandCenterPage } from '../features/incidents/CommandCenterPage'
import { IncidentDetailPage } from '../features/incidents/IncidentDetailPage'
import { NetworkPage } from '../features/network/NetworkPage'
import { Header } from './Header'
import { LabsPlaceholderPage } from './LabsPlaceholderPage'
import { NotFoundPage } from './NotFoundPage'

export function App() {
  const { pathname } = useLocation()
  const path = pathname.replace(/\/+$/, '') || '/'
  const mainRef = useRef<HTMLElement>(null)
  const previousPath = useRef(path)

  useEffect(() => {
    if (path === previousPath.current) return
    previousPath.current = path
    mainRef.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
  }, [path])

  return (
    <div className="min-h-dvh">
      <a className="skip" href="#content">
        Skip to content
      </a>
      <Header />
      <main id="content" tabIndex={-1} ref={mainRef}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/command" element={<CommandCenterPage />} />
          <Route path="/incidents/:id" element={<IncidentDetailPage />} />
          <Route path="/network" element={<NetworkPage />} />
          <Route path="/labs" element={<LabsPlaceholderPage />} />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>
    </div>
  )
}
