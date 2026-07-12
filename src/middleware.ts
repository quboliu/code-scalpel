import { NextResponse, type NextRequest } from 'next/server'
import { getModuleForPath, isModulePathEnabled } from './platform/modules/registry'

/**
 * buildCSP —— 每请求生成一个 nonce，并据此构造 Content-Security-Policy。
 *
 * 为什么 CSP 从 next.config.js 挪到这里（task 202607120521 / 架构评审 R3）：
 *
 * 原 CSP 含 `script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:`。`'unsafe-inline'`
 * 等于把 XSS 防御的纵深整层拆掉——评审亲验的那个登录页反射型 XSS
 * （`login?redirect=javascript:alert(document.domain)` 真的在本源执行了脚本）之所以能造成
 * 实际危害，正是因为 CSP 完全没有兜底：脚本一旦注入，就能读非 HttpOnly 的 `cs_csrf`
 * cookie、自带 CSRF token 发同源写请求，把 CSRF 双提交防护一并绕过。
 *
 * 注入点本身已由 safeRedirect 堵死。但「堵住这一个注入点」和「就算再有注入点也炸不出危害」
 * 是两件事——后者才是纵深防御。所以 'unsafe-inline' 必须拆掉。
 *
 * 拆掉它的代价是 Next.js 的水合内联脚本（self.__next_f.push(...)）会被 CSP 拦下。解法是
 * nonce：Next.js 会**自动**把 middleware 经请求头传下去的 nonce 贴到它自己生成的每个
 * <script> 上。配合 'strict-dynamic'，由这些受信脚本再动态加载的 chunk 也一并受信。
 *
 * 注意用 'wasm-unsafe-eval' 而不是 'unsafe-eval'：本站的 Graphviz / D2 是 WebAssembly，
 * CSP3 为 wasm 单独留了这个更窄的关键字——不必为了 wasm 把整个 eval 放开。
 */
function buildCSP(nonce: string): string {
    return [
        "default-src 'self'",
        "base-uri 'self'",
        "object-src 'none'",
        "frame-ancestors 'none'",
        // 'unsafe-inline' 已移除（R3）。
        `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'wasm-unsafe-eval' blob:`,
        // style-src 的 'unsafe-inline' 暂时保留：Tailwind/CVA 与多个渲染引擎会注入内联样式，
        // 且样式注入的危害面远小于脚本注入。收敛它属第二波。
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
        "img-src 'self' data: blob: http: https:",
        "font-src 'self' data: https://fonts.gstatic.com",
        "connect-src 'self' http: https: ws: wss:",
        "worker-src 'self' blob:",
        "frame-src 'self' http: https:",
    ].join('; ')
}

export function middleware(request: NextRequest) {
    const nonce = Buffer.from(crypto.randomUUID()).toString('base64')
    const csp = buildCSP(nonce)

    // 把 nonce 与 CSP 通过**请求头**传给 Next.js：它据此给自己的内联脚本贴 nonce。
    const requestHeaders = new Headers(request.headers)
    requestHeaders.set('x-nonce', nonce)
    requestHeaders.set('Content-Security-Policy', csp)

    const pathname = request.nextUrl.pathname

    const response = isModulePathEnabled(pathname)
        ? NextResponse.next({ request: { headers: requestHeaders } })
        : rewriteToModuleDisabled(request, pathname, requestHeaders)

    // 响应头上也要带 CSP —— 这才是真正约束浏览器的那一份。
    response.headers.set('Content-Security-Policy', csp)
    return response
}

function rewriteToModuleDisabled(request: NextRequest, pathname: string, requestHeaders: Headers) {
    const owner = getModuleForPath(pathname)
    const url = request.nextUrl.clone()
    url.pathname = '/module-disabled'
    if (owner) url.searchParams.set('module', owner.id)
    url.searchParams.set('from', pathname)

    return NextResponse.rewrite(url, { request: { headers: requestHeaders } })
}

export const config = {
    matcher: ['/((?!api|_next/static|_next/image|favicon.ico).*)'],
}
