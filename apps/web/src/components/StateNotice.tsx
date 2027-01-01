import type { ReactNode } from 'react'

export function StateNotice({
  kind,
  title,
  message,
  items,
  requestId,
  action,
}: {
  kind: 'loading' | 'empty' | 'error' | 'warning' | 'info' | 'success'
  title: string
  message: string
  items?: string[]
  requestId?: string | null
  action?: ReactNode
}) {
  const liveRole = kind === 'error' ? 'alert' : 'status'
  const isEyebrow = title === 'What changed'
  return (
    <div className={`state-notice state-${kind}`} role={liveRole}>
      <div className="state-notice-copy">
        <p className={isEyebrow ? 'state-notice-title state-notice-eyebrow' : 'state-notice-title'}>
          {title}
        </p>
        <p className="text-pretty">{message}</p>
        {items && items.length > 0 && (
          <ul className="state-notice-list">
            {items.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        )}
        {requestId && <p className="state-request-id">Request ID: {requestId}</p>}
      </div>
      {action && <div className="state-notice-actions">{action}</div>}
    </div>
  )
}
