export type ServerErrorEnvelope = {
  request_id: string
  trace_id: string
  code: string
  message: string
  details: unknown
}

const REQUEST_ID_HEADER = 'x-request-id'
const TRACE_ID_HEADER = 'x-trace-id'

export function requestIdFromHeaders(headers: Headers) {
  const existing = normalizeRequestId(headers.get(REQUEST_ID_HEADER))
  return existing || randomRequestId()
}

export function errorEnvelopeResponse(
  status: number,
  code: string,
  message: string,
  requestId: string,
  details: unknown = null,
) {
  const body: ServerErrorEnvelope = {
    request_id: requestId,
    trace_id: requestId,
    code,
    message,
    details,
  }
  return Response.json(body, {
    status,
    headers: {
      [REQUEST_ID_HEADER]: requestId,
      [TRACE_ID_HEADER]: requestId,
    },
  })
}

export function copyRequestTraceHeaders(source: Headers, target: Headers, requestId: string) {
  target.set(REQUEST_ID_HEADER, source.get(REQUEST_ID_HEADER) || requestId)
  target.set(TRACE_ID_HEADER, source.get(TRACE_ID_HEADER) || source.get(REQUEST_ID_HEADER) || requestId)
}

function normalizeRequestId(value: string | null) {
  const trimmed = value?.trim() ?? ''
  if (trimmed.length < 8 || trimmed.length > 128) return ''
  return /^[A-Za-z0-9_.:-]+$/.test(trimmed) ? trimmed : ''
}

function randomRequestId() {
  return globalThis.crypto?.randomUUID?.() ?? `req-${Date.now()}-${Math.random().toString(16).slice(2)}`
}
