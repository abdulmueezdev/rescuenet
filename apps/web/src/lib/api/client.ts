import { ApiError } from './errors'
import type { ApiEnvelope } from './types'

const REQUEST_TIMEOUT_MS = 10_000

export function queryString(params: Record<string, string | number | undefined | null>): string {
  const sp = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      sp.set(key, String(value))
    }
  }
  const encoded = sp.toString()
  return encoded ? `?${encoded}` : ''
}

function combineSignals(callerSignal?: AbortSignal): {
  signal: AbortSignal
  isCallerAborted: () => boolean
  isTimedOut: () => boolean
} {
  const timeoutSignal = AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  const signal = callerSignal ? AbortSignal.any([callerSignal, timeoutSignal]) : timeoutSignal
  return {
    signal,
    isCallerAborted: () => Boolean(callerSignal?.aborted),
    isTimedOut: () => timeoutSignal.aborted && !callerSignal?.aborted,
  }
}

function parseEnvelope<T>(raw: unknown, expectedSource: string): ApiEnvelope<T> {
  if (!raw || typeof raw !== 'object') {
    throw new ApiError({
      message: 'Unexpected response payload.',
      code: 'invalid_envelope',
      kind: 'envelope',
    })
  }
  const obj = raw as Record<string, unknown>
  const meta = obj.meta as Record<string, unknown> | undefined
  if (!('data' in obj) || !meta || meta.source !== expectedSource) {
    throw new ApiError({
      message: 'Unrecognized response metadata source.',
      code: 'invalid_envelope',
      kind: 'envelope',
    })
  }
  return raw as ApiEnvelope<T>
}

export async function requestJson<T>(
  path: string,
  {
    method = 'GET',
    body,
    csrfToken,
    idempotencyKey,
    signal: callerSignal,
    expectedSource = 'educational_simulation',
  }: {
    method?: 'GET' | 'POST' | 'PATCH'
    body?: unknown
    csrfToken?: string
    idempotencyKey?: string
    signal?: AbortSignal
    expectedSource?: 'service' | 'saved_packet_tracer_snapshot' | 'educational_simulation'
  } = {},
): Promise<T> {
  const headers: Record<string, string> = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (csrfToken) headers['X-CSRF-Token'] = csrfToken
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey

  const combined = combineSignals(callerSignal)
  let response: Response
  try {
    response = await fetch(`/api/v1/${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      credentials: 'same-origin',
      cache: 'no-store',
      signal: combined.signal,
    })
  } catch (err) {
    if (combined.isCallerAborted()) {
      throw new ApiError({ message: 'Request cancelled.', code: 'aborted', kind: 'abort' })
    }
    if (
      combined.isTimedOut() ||
      (err instanceof DOMException && (err.name === 'TimeoutError' || err.name === 'AbortError'))
    ) {
      throw new ApiError({
        message: 'The request timed out before confirmation arrived.',
        code: 'timeout',
        kind: 'timeout',
      })
    }
    throw new ApiError({
      message: 'Network connection interrupted before receiving a server response.',
      code: 'network_error',
      kind: 'network',
    })
  }

  let parsed: unknown = null
  try {
    parsed = await response.json()
  } catch {
    if (!response.ok) {
      throw new ApiError({
        status: response.status,
        message: `Server returned HTTP ${response.status}.`,
        code: `http_${response.status}`,
        kind: 'http',
      })
    }
    throw new ApiError({
      status: response.status,
      message: 'Expected JSON response from API.',
      code: 'invalid_json',
      kind: 'envelope',
    })
  }

  if (!response.ok) {
    const errObj = parsed as {
      error?: { code?: string; message?: string }
      request_id?: string
    } | null
    throw new ApiError({
      status: response.status,
      code: errObj?.error?.code ?? `http_${response.status}`,
      message: errObj?.error?.message ?? `Request failed (${response.status}).`,
      requestId: errObj?.request_id ?? null,
      kind: 'http',
    })
  }

  return parseEnvelope<T>(parsed, expectedSource).data
}
