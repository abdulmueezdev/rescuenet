export type ErrorKind = 'http' | 'network' | 'timeout' | 'abort' | 'envelope'

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly requestId: string | null
  readonly kind: ErrorKind

  constructor({
    message,
    status = 0,
    code = 'request_failed',
    requestId = null,
    kind = 'http',
  }: {
    message: string
    status?: number
    code?: string
    requestId?: string | null
    kind?: ErrorKind
  }) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.requestId = requestId
    this.kind = kind
  }

  isUncertain(): boolean {
    return this.kind === 'network' || this.kind === 'timeout' || this.status >= 500
  }
}

export function describeApiError(error: unknown): string {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error && error.message) return error.message
  return 'Request failed.'
}
