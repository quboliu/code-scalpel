import { type NextRequest } from 'next/server'
import { forwardSessionRefresh } from '@/lib/server/authSessionProxy'

export const dynamic = 'force-dynamic'

export function POST(req: NextRequest) {
  return forwardSessionRefresh(req)
}
