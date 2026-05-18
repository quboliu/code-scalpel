import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

// 旧 /draw?engine=v2|v3|legacy 入口已删 —— 这里 hard 404，保证 status code 也是 404
// （Next 14 page-level notFound() 在 force-dynamic 下仍会返 200 状态码，body 才是 404 UI）。
export function middleware(req: NextRequest) {
    if (req.nextUrl.pathname === '/draw' && req.nextUrl.searchParams.has('engine')) {
        return new NextResponse('Not Found', {
            status: 404,
            headers: { 'content-type': 'text/plain; charset=utf-8' },
        })
    }
    return NextResponse.next()
}

export const config = {
    matcher: ['/draw'],
}
