import type { NextResponse } from 'next/server'
import { SESSION_MAX_AGE, TOKEN_COOKIE } from '@/lib/authConstants'

type CookieReader = {
  get(name: string): { value: string } | undefined
}

export type SessionRequest = {
  headers: Headers
  cookies: CookieReader
}

export function requestBearerFallbackEnabled() {
  const raw = process.env.CS_ALLOW_REQUEST_BEARER ?? ''
  return raw === '1' || raw.toLowerCase() === 'true'
}

export function sessionCookieSecure() {
  const raw = process.env.CS_SESSION_COOKIE_SECURE
  if (raw != null) return !(raw === '0' || raw.toLowerCase() === 'false')
  return process.env.NODE_ENV === 'production'
}

export function sessionCookieOptions(maxAge = SESSION_MAX_AGE) {
  return {
    name: TOKEN_COOKIE,
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: sessionCookieSecure(),
    path: '/',
    maxAge,
  }
}

export function setSessionCookie(response: NextResponse, token: string) {
  response.cookies.set({
    ...sessionCookieOptions(),
    value: token,
  })
}

export function clearSessionCookie(response: NextResponse) {
  response.cookies.set({
    ...sessionCookieOptions(0),
    value: '',
  })
}

export function readRequestBearerToken(authHeader: string | null): string | null {
  const match = authHeader?.match(/^\s*Bearer\s+(.+?)\s*$/i)
  return match?.[1] ?? null
}

export function readSessionToken(req: SessionRequest): string | null {
  const cookieToken = req.cookies.get(TOKEN_COOKIE)?.value
  if (cookieToken) return cookieToken
  if (!requestBearerFallbackEnabled()) return null
  return readRequestBearerToken(req.headers.get('authorization'))
}
