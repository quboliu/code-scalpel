import { type NextRequest } from 'next/server'
import { forwardCredentialAuth } from '@/lib/server/authSessionProxy'

export const dynamic = 'force-dynamic'

export function POST(req: NextRequest) {
  return forwardCredentialAuth(req, 'auth/register')
}
