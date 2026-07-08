import { NextResponse } from 'next/server'
import { setSessionCookie } from './session'

type BackendAuthResponse = {
  token?: unknown
  user?: unknown
}

const BASE = (process.env.CS_BACKEND_URL || 'http://localhost:8080').replace(/\/+$/, '') + '/api/v1'

function jsonResponse(body: unknown, init: ResponseInit) {
  return NextResponse.json(body, init)
}

export async function forwardCredentialAuth(req: Request, upstreamPath: 'auth/login' | 'auth/register') {
  const body = await req.text()
  const upstream = await fetch(`${BASE}/${upstreamPath}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body,
    cache: 'no-store',
  })

  const contentType = upstream.headers.get('content-type') || 'application/json'
  const text = await upstream.text()

  if (!upstream.ok) {
    return new Response(text || JSON.stringify({ error: 'authentication failed' }), {
      status: upstream.status,
      headers: { 'content-type': contentType },
    })
  }

  let payload: BackendAuthResponse
  try {
    payload = JSON.parse(text) as BackendAuthResponse
  } catch {
    return jsonResponse({ error: 'invalid auth response' }, { status: 502 })
  }

  if (typeof payload.token !== 'string' || !payload.user) {
    return jsonResponse({ error: 'invalid auth response' }, { status: 502 })
  }

  const response = jsonResponse({ user: payload.user, token: null }, { status: upstream.status })
  setSessionCookie(response, payload.token)
  return response
}
