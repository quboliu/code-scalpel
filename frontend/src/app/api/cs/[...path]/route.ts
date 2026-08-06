import { NextRequest } from 'next/server'

import { csRaw } from '@/lib/server/backend'
import { readSessionToken } from '@/lib/server/session'
import { hasNullBodyStatus } from '@/lib/server/httpResponse'
import { copyRequestTraceHeaders, errorEnvelopeResponse, requestIdFromHeaders } from '@/lib/server/errorEnvelope'
import { validateCsrf } from '@/lib/server/csrf'

export const dynamic = 'force-dynamic'

/* Authenticated proxy: /api/cs/<path...>?<query> -> code-scalpel /api/v1/<path...>.
   Default session source is the HttpOnly cs_token cookie. Request Authorization is accepted
   only when CS_ALLOW_REQUEST_BEARER=1 is explicitly enabled for a legacy compatibility window. */

const unauthorized = (requestId: string) =>
  errorEnvelopeResponse(401, 'unauthorized', 'unauthenticated', requestId)

function encodePath(path: string[]) {
  return path.map(encodeURIComponent).join('/')
}

function copyUpstreamHeaders(upstream: Response, requestId: string) {
  const headers = new Headers()
  for (const name of ['content-type', 'content-disposition', 'cache-control', 'etag', 'last-modified']) {
    const value = upstream.headers.get(name)
    if (value) headers.set(name, value)
  }
  copyRequestTraceHeaders(upstream.headers, headers, requestId)
  const contentType = upstream.headers.get('content-type') ?? ''
  if (contentType.includes('text/event-stream')) {
    headers.set('content-type', 'text/event-stream; charset=utf-8')
    headers.set('cache-control', 'no-cache, no-transform')
    headers.set('x-accel-buffering', 'no')
  }
  return headers
}

async function readForwardBody(req: NextRequest): Promise<{ body?: ArrayBuffer; contentType?: string | null }> {
  const buffer = await req.arrayBuffer().catch(() => new ArrayBuffer(0))
  if (buffer.byteLength === 0) return {}
  return {
    body: buffer,
    contentType: req.headers.get('content-type'),
  }
}

async function proxy(method: string, req: NextRequest, path: string[]) {
  const requestId = requestIdFromHeaders(req.headers)
  const token = readSessionToken(req)
  if (!token) return unauthorized(requestId)
  const csrfError = validateCsrf(req, requestId)
  if (csrfError) return csrfError
  const p = encodePath(path)
  const query = req.nextUrl.searchParams.toString()
  const accept = req.headers.get('accept')
  try {
    const body = method === 'GET' || method === 'HEAD' ? {} : await readForwardBody(req)
    const res = await csRaw(token, method, p, query, {
      ...body,
      accept,
      requestId,
      userAgent: req.headers.get('user-agent'),
      forwardedFor: req.headers.get('x-forwarded-for'),
    })
    return new Response(hasNullBodyStatus(res.status) ? null : res.body, {
      status: res.status,
      headers: copyUpstreamHeaders(res, requestId),
    })
  } catch (e) {
    return errorEnvelopeResponse(502, 'bad_gateway', 'backend unreachable', requestId, String(e))
  }
}

export const GET = (req: NextRequest, { params }: { params: { path: string[] } }) => proxy('GET', req, params.path)
export const POST = (req: NextRequest, { params }: { params: { path: string[] } }) => proxy('POST', req, params.path)

export const PUT = (req: NextRequest, { params }: { params: { path: string[] } }) => proxy('PUT', req, params.path)
export const PATCH = (req: NextRequest, { params }: { params: { path: string[] } }) => proxy('PATCH', req, params.path)
export const DELETE = (req: NextRequest, { params }: { params: { path: string[] } }) => proxy('DELETE', req, params.path)
