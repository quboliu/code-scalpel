import { type NextRequest, type NextResponse } from 'next/server'
import { CSRF_COOKIE, CSRF_HEADER, SESSION_MAX_AGE } from '@/lib/authConstants'
import { errorEnvelopeResponse } from './errorEnvelope'
import { sessionCookieSecure } from './session'

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

export function csrfCookieOptions(maxAge = SESSION_MAX_AGE) {
  return {
    name: CSRF_COOKIE,
    httpOnly: false,
    sameSite: 'lax' as const,
    secure: sessionCookieSecure(),
    path: '/',
    maxAge,
  }
}

export function setCsrfCookie(response: NextResponse, token = randomCsrfToken()) {
  response.cookies.set({
    ...csrfCookieOptions(),
    value: token,
  })
  return token
}

export function clearCsrfCookie(response: NextResponse) {
  response.cookies.set({
    ...csrfCookieOptions(0),
    value: '',
  })
}

export function validateCsrf(req: NextRequest, requestId: string) {
  if (SAFE_METHODS.has(req.method.toUpperCase())) return null

  const cookieToken = normalizeCsrfToken(req.cookies.get(CSRF_COOKIE)?.value)
  const headerToken = normalizeCsrfToken(req.headers.get(CSRF_HEADER))
  if (!cookieToken || !headerToken || cookieToken !== headerToken) {
    return errorEnvelopeResponse(403, 'forbidden', 'csrf token is missing or invalid', requestId)
  }
  return null
}

function normalizeCsrfToken(value: string | null | undefined) {
  const token = value?.trim() ?? ''
  if (token.length < 16 || token.length > 128) return ''
  return /^[A-Za-z0-9_.:-]+$/.test(token) ? token : ''
}

function randomCsrfToken() {
  return globalThis.crypto?.randomUUID?.() ?? `csrf-${Date.now()}-${Math.random().toString(16).slice(2)}`
}
