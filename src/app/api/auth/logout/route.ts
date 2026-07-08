import { type NextRequest } from 'next/server'
import { forwardSessionLogout } from '@/lib/server/authSessionProxy'

export const dynamic = 'force-dynamic'

export function POST(req: NextRequest) {
  return forwardSessionLogout(req, 'current')
}
