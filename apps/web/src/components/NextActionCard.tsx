import { type ReactNode, useId } from 'react'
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
  primaryAction: NextActionSpec
  secondaryActions?: ReactNode
  footerNote?: string
}) {
  const generatedId = useId()
  const headingId = id ?? generatedId

  return (
    <section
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
            <Link className="pill primary" to={primaryAction.to}>
              {primaryAction.label}
            </Link>
          ) : (
            <button
              type="button"
              className="pill primary"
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
