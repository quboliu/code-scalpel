import { NextRequest } from 'next/server'
import { cookies } from 'next/headers'

import { csGet, csRaw, csWrite } from '@/lib/server/backend'
import { TOKEN_COOKIE } from '@/lib/authConstants'
import { hasNullBodyStatus, responseBodyForStatus } from '@/lib/server/httpResponse'

export const dynamic = 'force-dynamic'

/* Authenticated proxy: /api/cs/<path...>?<query> -> code-scalpel /api/v1/<path...>.
   Forwards the logged-in user's bearer token (request Authorization, then cs_token cookie); 401 if
   there's no session so the client can bounce to /login. */

function bearerToken(authHeader: string | null): string | null {
  const match = authHeader?.match(/^\s*Bearer\s+(.+?)\s*$/i)
  return match?.[1] ?? null
}

function sessionToken(req: NextRequest): string | null {
  const requestToken = bearerToken(req.headers.get('authorization'))
  if (requestToken) return requestToken
  return cookies().get(TOKEN_COOKIE)?.value ?? null
}

const unauthorized = () => Response.json({ error: 'unauthenticated' }, { status: 401 })

export async function GET(req: NextRequest, { params }: { params: { path: string[] } }) {
  const token = sessionToken(req)
  if (!token) return unauthorized()
  const path = params.path.map(encodeURIComponent).join('/')
  const query = req.nextUrl.searchParams.toString()
  try {
    const r = await csGet(token, path, query)
    return new Response(responseBodyForStatus(r.status, r.body), { status: r.status, headers: { 'content-type': r.contentType } })
  } catch (e) {
    return Response.json({ error: 'backend unreachable', detail: String(e) }, { status: 502 })
  }
}

export async function POST(req: NextRequest, { params }: { params: { path: string[] } }) {
  const token = sessionToken(req)
  if (!token) return unauthorized()
  const path = params.path.map(encodeURIComponent).join('/')
  const query = req.nextUrl.searchParams.toString()
  const body = await req.text()
  try {
    const res = await csRaw(token, 'POST', path, query, body)
    const ct = res.headers.get('content-type') || 'application/json'
    // Stream Server-Sent Events straight through (e.g. draw-agent/chat) — don't buffer.
    if (ct.includes('text/event-stream') && res.body) {
      return new Response(res.body, {
        status: res.status,
        headers: {
          'content-type': 'text/event-stream; charset=utf-8',
          'cache-control': 'no-cache, no-transform',
          connection: 'keep-alive',
          'x-accel-buffering': 'no',
        },
      })
    }
    return new Response(hasNullBodyStatus(res.status) ? null : await res.text(), { status: res.status, headers: { 'content-type': ct } })
  } catch (e) {
    return Response.json({ error: 'backend unreachable', detail: String(e) }, { status: 502 })
  }
}

async function write(method: 'PUT' | 'PATCH' | 'DELETE', req: NextRequest, path: string[]) {
  const token = sessionToken(req)
  if (!token) return unauthorized()
  const p = path.map(encodeURIComponent).join('/')
  const query = req.nextUrl.searchParams.toString()
  const raw = await req.text().catch(() => '')
  try {
    const r = await csWrite(token, method, p, query, raw || undefined)
    return new Response(responseBodyForStatus(r.status, r.body), { status: r.status, headers: { 'content-type': r.contentType } })
  } catch (e) {
    return Response.json({ error: 'backend unreachable', detail: String(e) }, { status: 502 })
  }
}

export const PUT = (req: NextRequest, { params }: { params: { path: string[] } }) => write('PUT', req, params.path)
export const PATCH = (req: NextRequest, { params }: { params: { path: string[] } }) => write('PATCH', req, params.path)
export const DELETE = (req: NextRequest, { params }: { params: { path: string[] } }) => write('DELETE', req, params.path)
