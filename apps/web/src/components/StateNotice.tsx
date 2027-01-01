import type { ReactNode } from 'react'

export function StateNotice({
  kind,
  title,
  message,
  requestId,
  action,
}: {
  kind: 'loading' | 'empty' | 'error' | 'warning' | 'info'
  title: string
  message: string
  requestId?: string | null
  action?: ReactNode
}) {
  const liveRole = kind === 'error' ? 'alert' : 'status'
  return (
    <div className={`state-notice state-${kind}`} role={liveRole}>
      <div className="state-notice-copy">
        <p className="state-notice-title">{title}</p>
        <p className="text-pretty">{message}</p>
        {requestId && <p className="state-request-id">Request ID: {requestId}</p>}
      </div>
      {action && <div className="state-notice-actions">{action}</div>}
    </div>
  )
}
