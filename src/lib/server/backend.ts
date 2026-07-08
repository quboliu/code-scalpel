import 'server-only'

import { hasNullBodyStatus } from './httpResponse'

/* Server-side forwarder to code-scalpel. The bearer token is the
   logged-in user's JWT (from the cs_token httpOnly cookie), passed in by the
   /api/cs route handler — so every backend call runs AS that user. */

const BASE = (process.env.CS_BACKEND_URL || 'http://localhost:8080') + '/api/v1'

export type UpstreamResult = { status: number; body: string | null; contentType: string }
type ForwardOptions = {
  body?: BodyInit
  contentType?: string | null
  accept?: string | null
  requestId?: string
}

async function forward(
  token: string,
  method: string,
  path: string,
  query: string,
  options: ForwardOptions = {},
): Promise<UpstreamResult> {
  const url = `${BASE}/${path}${query ? `?${query}` : ''}`
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  }
  if (options.contentType) headers['Content-Type'] = options.contentType
  if (options.accept) headers.Accept = options.accept
  if (options.requestId) headers['X-Request-Id'] = options.requestId

  const res = await fetch(url, {
    method,
    headers,
    ...(options.body != null ? { body: options.body } : {}),
    cache: 'no-store',
  })
  return {
    status: res.status,
    body: hasNullBodyStatus(res.status) ? null : await res.text(),
    contentType: res.headers.get('content-type') || 'application/json',
  }
}

/** Forward an authenticated GET to `/api/v1/<path>?<query>`. */
export function csGet(token: string, path: string, query: string) {
  return forward(token, 'GET', path, query)
}

/** Forward an authenticated POST (JSON body) to `/api/v1/<path>`. */
export function csPost(token: string, path: string, query: string, body: string) {
  return forward(token, 'POST', path, query, { body, contentType: 'application/json' })
}

/** Forward an authenticated write (PUT/PATCH/DELETE). Body optional. */
export function csWrite(
  token: string,
  method: 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  query: string,
  body?: string,
) {
  return forward(token, method, path, query, body != null ? { body, contentType: 'application/json' } : {})
}

/** Forward and return the RAW upstream Response (not buffered), so SSE bodies
    (text/event-stream, e.g. draw-agent/chat) can be streamed straight through the proxy. */
export function csRaw(
  token: string,
  method: string,
  path: string,
  query: string,
  options: ForwardOptions = {},
) {
  const url = `${BASE}/${path}${query ? `?${query}` : ''}`
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  }
  if (options.contentType) headers['Content-Type'] = options.contentType
  if (options.accept) headers.Accept = options.accept
  if (options.requestId) headers['X-Request-Id'] = options.requestId

  return fetch(url, {
    method,
    headers,
    ...(options.body != null ? { body: options.body } : {}),
    cache: 'no-store',
  })
}
