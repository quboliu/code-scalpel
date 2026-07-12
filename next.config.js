/** @type {import('next').NextConfig} */
const createNextIntlPlugin = require('next-intl/plugin')

// i18n (next-intl, cookie mode — no URL routing). Locale is resolved in i18n/request.ts.
const withNextIntl = createNextIntlPlugin('./i18n/request.ts')

// Content-Security-Policy 已移出本文件，改由 src/middleware.ts 逐请求下发（task
// 202607120521 / 评审 R3）。
//
// 原因：这里是**静态** header，发不出 per-request nonce，因此只能靠 `'unsafe-inline'`
// 让 Next.js 的水合内联脚本跑起来——而 `'unsafe-inline'` 等于把 XSS 防御的纵深整层拆掉。
// nonce 必须每请求现生成，只有 middleware 能做到。
//
// **不要把 CSP 加回这里**：两处都设的话，浏览器会同时执行两条策略（取交集），静态的那条
// 没有 nonce，会把 middleware 下发的 nonce 脚本一并拦掉，页面直接白屏。
const securityHeaders = [
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
]

const nextConfig = {
    // Enable standalone output for Docker
    output: 'standalone',
    skipTrailingSlashRedirect: true,

    // Transpile Excalidraw / D2 packages (ESM + browser APIs; @terrastruct/d2 also has a
    // broken package.json exports field that webpack rejects unless transpiled)
    transpilePackages: ['@excalidraw/excalidraw', '@excalidraw/mermaid-to-excalidraw', '@terrastruct/d2'],

    // Webpack: D2 wasm + workaround for @terrastruct/d2 exports field bug
    webpack: (config) => {
        const path = require('path')
        config.resolve.alias = {
            ...(config.resolve.alias || {}),
            '@terrastruct/d2$': path.resolve(__dirname, 'node_modules/@terrastruct/d2/dist/browser/index.js'),
        }
        return config
    },

    // Disable x-powered-by header
    poweredByHeader: false,

    async headers() {
        return [
            {
                source: '/:path*',
                headers: securityHeaders,
            },
            {
                source: '/__cs-config.js',
                headers: [
                    {
                        key: 'Cache-Control',
                        value: 'no-store',
                    },
                ],
            },
        ]
    },

    // Route redirects for backward compatibility
    async redirects() {
        return [
            {
                source: '/workbench/:path*',
                destination: '/studio',
                permanent: true,
            },
            {
                source: '/workbench',
                destination: '/studio',
                permanent: true,
            },
            {
                source: '/projects/:path*',
                destination: '/codesets/:path*',
                permanent: true,
            },
            {
                source: '/projects',
                destination: '/codesets',
                permanent: true,
            },
            {
                source: '/templates',
                destination: '/doc-templates',
                permanent: true,
            },
            {
                source: '/templates/:path*',
                destination: '/doc-templates/:path*',
                permanent: true,
            },
            {
                source: '/observability',
                destination: '/tasks',
                permanent: true,
            },
        ]
    },

    async rewrites() {
        const upstream = process.env.DRAWIO_UPSTREAM || 'http://drawio:8080'
        return [
            { source: '/draw', destination: `${upstream}/draw` },
            { source: '/draw/:path*', destination: `${upstream}/draw/:path*` },
        ]
    },
}

module.exports = withNextIntl(nextConfig)
