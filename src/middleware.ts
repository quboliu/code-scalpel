import { NextResponse, type NextRequest } from 'next/server'
import { getModuleForPath, isModulePathEnabled } from './platform/modules/registry'

export function middleware(request: NextRequest) {
    const pathname = request.nextUrl.pathname

    if (isModulePathEnabled(pathname)) {
        return NextResponse.next()
    }

    const owner = getModuleForPath(pathname)
    const url = request.nextUrl.clone()
    url.pathname = '/module-disabled'
    if (owner) url.searchParams.set('module', owner.id)
    url.searchParams.set('from', pathname)

    return NextResponse.rewrite(url)
}

export const config = {
    matcher: ['/((?!api|_next/static|_next/image|favicon.ico).*)'],
}
