import { type ReactNode, useEffect, useId, useRef } from 'react'
import { Link } from 'react-router'
import { StatusBadge, type StatusGlyph, type StatusTone } from './StatusBadge'

export interface NextActionSpec {
  label: string
  onClick?: () => void
  to?: string
  disabled?: boolean
}

export function NextActionCard({
  id,
  className,
  heading,
  phaseLabel,
  phaseTone,
  phaseGlyph,
  summary,
  primaryAction,
  busy = false,
  reportOpen = false,
  secondaryActions,
  footerNote,
}: {
  id?: string
  className?: string
  heading: string
  phaseLabel: string
  phaseTone: StatusTone
  phaseGlyph: StatusGlyph
  summary: string
  busy?: boolean
  reportOpen?: boolean
  primaryAction: NextActionSpec
  secondaryActions?: ReactNode
  footerNote?: string
}) {
  const dock = useRef<HTMLElement>(null)
  // Route focus and native dialog restoration finish before we hand back the workflow.
  useEffect(() => {
    if (busy) return
    const frame = requestAnimationFrame(() => {
      if (!document.querySelector('dialog:modal, .incident-network-presentation')) dock.current?.focus({ preventScroll: true })
    })
    return () => cancelAnimationFrame(frame)
  }, [busy])
  const generatedId = useId()
  const headingId = id ?? generatedId

  return (
    <section
      ref={dock}
      tabIndex={-1}
      className={className ? `panel next-action-card ${className}` : 'panel next-action-card'}
      aria-labelledby={headingId}
    >
      <div className="next-action-head">
        <div className="next-action-title-group">
          <h2 id={headingId}>{heading}</h2>
          <StatusBadge label={phaseLabel} tone={phaseTone} glyph={phaseGlyph} />
        </div>
      </div>
      <p className="next-message text-pretty" role="status">
        {summary}
      </p>
      <div className="next-action-bar">
        <div className="next-action-primary">
          {primaryAction.to ? (
            <Link className={reportOpen ? 'pill' : 'pill primary'} to={primaryAction.to}>
              {primaryAction.label}
            </Link>
          ) : (
            <button
              type="button"
              className={reportOpen ? 'pill' : 'pill primary'}
              disabled={primaryAction.disabled}
              onClick={primaryAction.onClick}
            >
              {primaryAction.label}
            </button>
          )}
        </div>
        {secondaryActions && <div className="next-action-secondary">{secondaryActions}</div>}
      </div>
      {footerNote && <p className="meta-line next-action-note">{footerNote}</p>}
    </section>
  )
}
