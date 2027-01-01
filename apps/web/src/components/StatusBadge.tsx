export type StatusTone = 'neutral' | 'info' | 'ok' | 'warn' | 'danger' | 'violet'
export type StatusGlyph = 'check' | 'dot' | 'warn' | 'cross' | 'clock' | 'route' | 'lock'

const toneBg: Record<StatusTone, string> = {
  neutral: 'var(--color-soft-mist)',
  info: 'var(--color-electric-blue)',
  ok: 'var(--color-mint-pop)',
  warn: 'var(--color-sunburst)',
  danger: 'var(--color-ember)',
  violet: 'var(--color-voltage-violet)',
}

const toneInk: Record<StatusTone, string> = {
  neutral: 'var(--color-carbon)',
  info: 'var(--color-carbon)',
  ok: 'var(--color-carbon)',
  warn: 'var(--color-carbon)',
  danger: 'var(--color-carbon)',
  violet: 'var(--color-paper-white)',
}

function BadgeGlyph({ glyph }: { glyph: StatusGlyph }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {glyph === 'check' && <path d="M3 8.5 6.5 12 13 4.5" />}
      {glyph === 'dot' && <circle cx="8" cy="8" r="4" fill="currentColor" />}
      {glyph === 'warn' && <path d="M8 2.5 14 13.5H2L8 2.5ZM8 6.5v3.5M8 11.7v.3" />}
      {glyph === 'cross' && <path d="M4 4l8 8M12 4l-8 8" />}
      {glyph === 'clock' && (
        <>
          <circle cx="8" cy="8" r="5.5" />
          <path d="M8 5v3.2l2.2 1.3" />
        </>
      )}
      {glyph === 'route' && <path d="M2.5 12h4l3-8h4M11.5 2l2 2-2 2" />}
      {glyph === 'lock' && (
        <>
          <rect x="3.5" y="7" width="9" height="6.5" rx="1.5" />
          <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
        </>
      )}
    </svg>
  )
}

export function StatusBadge({
  label,
  tone = 'neutral',
  glyph = 'dot',
}: {
  label: string
  tone?: StatusTone
  glyph?: StatusGlyph
}) {
  return (
    <span className="status-badge" style={{ backgroundColor: toneBg[tone], color: toneInk[tone] }}>
      <BadgeGlyph glyph={glyph} />
      <span>{label}</span>
    </span>
  )
}

export function toneForSeverity(severity: string): { tone: StatusTone; glyph: StatusGlyph } {
  switch (severity) {
    case 'critical':
      return { tone: 'danger', glyph: 'warn' }
    case 'high':
      return { tone: 'warn', glyph: 'warn' }
    case 'medium':
      return { tone: 'info', glyph: 'dot' }
    default:
      return { tone: 'ok', glyph: 'dot' }
  }
}

export function toneForStatus(status: string): { tone: StatusTone; glyph: StatusGlyph } {
  switch (status) {
    case 'delivered':
    case 'acknowledged':
    case 'resolved':
    case 'modeled_reachable':
    case 'permitted':
    case 'enabled':
      return { tone: 'ok', glyph: 'check' }
    case 'responding':
      return { tone: 'violet', glyph: 'route' }
    case 'dispatching':
    case 'classified':
      return { tone: 'info', glyph: 'route' }
    case 'pending':
    case 'reported':
    case 'backup':
      return { tone: 'warn', glyph: 'clock' }
    case 'blocked':
    case 'blocked_by_acl':
      return { tone: 'danger', glyph: 'lock' }
    case 'unreachable':
    case 'modeled_unreachable':
    case 'disabled':
      return { tone: 'danger', glyph: 'cross' }
    case 'cancelled':
    case 'unsupported':
      return { tone: 'neutral', glyph: 'cross' }
    default:
      return { tone: 'neutral', glyph: 'dot' }
  }
}
