import { NextResponse, type NextRequest } from 'next/server'
import { copyRequestTraceHeaders, errorEnvelopeResponse, requestIdFromHeaders } from './errorEnvelope'
import { clearSessionCookie, readSessionToken, setSessionCookie } from './session'
import { clearCsrfCookie, setCsrfCookie, validateCsrf } from './csrf'

type BackendAuthResponse = {
  token?: unknown
  session_token?: unknown
  user?: unknown
  session?: unknown
}

const BASE = (process.env.CS_BACKEND_URL || 'http://localhost:8080').replace(/\/+$/, '') + '/api/v1'

function jsonResponse(body: unknown, init: ResponseInit) {
  return NextResponse.json(body, init)
}

/* 会话元数据头透传：后端在 login/register/refresh 时落库 UserAgent + ClientIP。
   BFF 用 Node fetch 重新发起请求，不透传这两个头的话，所有会话都会被记成
   「node / docker 网桥 IP」（账号页会话列表因此全是垃圾数据）。
   Caddy 边缘已把真实客户端 IP 追加进 x-forwarded-for，原样传给 gin 即可解析。 */
export function clientMetadataHeaders(req: NextRequest): Record<string, string> {
  const headers: Record<string, string> = {}
  const userAgent = req.headers.get('user-agent')
  if (userAgent) headers['User-Agent'] = userAgent
  const forwardedFor = req.headers.get('x-forwarded-for')
  if (forwardedFor) headers['X-Forwarded-For'] = forwardedFor
  return headers
}

function copyUpstreamError(upstream: Response, text: string, contentType: string, requestId: string) {
  const headers = new Headers({ 'content-type': contentType })
  copyRequestTraceHeaders(upstream.headers, headers, requestId)
  return new Response(text || JSON.stringify({ error: 'authentication failed' }), {
    status: upstream.status,
    headers,
  })
}

export async function forwardCredentialAuth(req: NextRequest, upstreamPath: 'auth/login' | 'auth/register') {
  const requestId = requestIdFromHeaders(req.headers)
  const body = await req.text()
  const upstream = await fetch(`${BASE}/${upstreamPath}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'X-Request-Id': requestId, ...clientMetadataHeaders(req) },
    body,
    cache: 'no-store',
  })

  const contentType = upstream.headers.get('content-type') || 'application/json'
  const text = await upstream.text()

  if (!upstream.ok) {
    return copyUpstreamError(upstream, text, contentType, requestId)
  }

  let payload: BackendAuthResponse
  try {
    payload = JSON.parse(text) as BackendAuthResponse
  } catch {
    return errorEnvelopeResponse(502, 'bad_gateway', 'invalid auth response', requestId)
  }

  const sessionToken = typeof payload.session_token === 'string' ? payload.session_token : payload.token
  if (typeof sessionToken !== 'string' || !payload.user) {
    return errorEnvelopeResponse(502, 'bad_gateway', 'invalid auth response', requestId)
  }

  const response = jsonResponse({ user: payload.user, token: null }, { status: upstream.status })
  setSessionCookie(response, sessionToken)
  setCsrfCookie(response)
  return response
}

export async function forwardSessionRefresh(req: NextRequest) {
  const requestId = requestIdFromHeaders(req.headers)
  const csrfError = validateCsrf(req, requestId)
  if (csrfError) return csrfError
  const token = readSessionToken(req)
  if (!token) return errorEnvelopeResponse(401, 'unauthorized', 'unauthenticated', requestId)

  const upstream = await fetch(`${BASE}/auth/sessions/refresh`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'X-Request-Id': requestId, ...clientMetadataHeaders(req) },
    cache: 'no-store',
  })
  const contentType = upstream.headers.get('content-type') || 'application/json'
  const text = await upstream.text()
  if (!upstream.ok) return copyUpstreamError(upstream, text, contentType, requestId)

  let payload: BackendAuthResponse
  try {
    payload = JSON.parse(text) as BackendAuthResponse
  } catch {
    return errorEnvelopeResponse(502, 'bad_gateway', 'invalid auth response', requestId)
  }
  const sessionToken = typeof payload.session_token === 'string' ? payload.session_token : payload.token
  if (typeof sessionToken !== 'string' || !payload.user) {
    return errorEnvelopeResponse(502, 'bad_gateway', 'invalid auth response', requestId)
  }
  const response = jsonResponse({ user: payload.user, token: null }, { status: upstream.status })
  setSessionCookie(response, sessionToken)
  setCsrfCookie(response)
  return response
}

export async function forwardSessionLogout(req: NextRequest, scope: 'current' | 'all') {
  const requestId = requestIdFromHeaders(req.headers)
  const token = readSessionToken(req)
  if (token) {
    const csrfError = validateCsrf(req, requestId)
    if (csrfError) return csrfError
    const upstreamPath = scope === 'all' ? 'auth/sessions' : 'auth/sessions/current'
    const upstream = await fetch(`${BASE}/${upstreamPath}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}`, 'X-Request-Id': requestId },
      cache: 'no-store',
    })
    if (!upstream.ok) {
      const contentType = upstream.headers.get('content-type') || 'application/json'
      const text = await upstream.text()
      return copyUpstreamError(upstream, text, contentType, requestId)
    }
  }

  const response = NextResponse.json({ ok: true })
  clearSessionCookie(response)
  clearCsrfCookie(response)
  return response
}
