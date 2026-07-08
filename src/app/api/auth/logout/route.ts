import { NextResponse } from 'next/server'
import { clearSessionCookie } from '@/lib/server/session'

export const dynamic = 'force-dynamic'

export function POST() {
  const response = NextResponse.json({ ok: true })
  clearSessionCookie(response)
  return response
}
