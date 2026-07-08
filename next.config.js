/** @type {import('next').NextConfig} */
const createNextIntlPlugin = require('next-intl/plugin')

// i18n (next-intl, cookie mode — no URL routing). Locale is resolved in i18n/request.ts.
const withNextIntl = createNextIntlPlugin('./i18n/request.ts')

const securityHeaders = [
    {
        key: 'Content-Security-Policy',
        value: [
            "default-src 'self'",
            "base-uri 'self'",
            "object-src 'none'",
            "frame-ancestors 'none'",
            "script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:",
            "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
            "img-src 'self' data: blob: http: https:",
            "font-src 'self' data: https://fonts.gstatic.com",
            "connect-src 'self' http: https: ws: wss:",
            "worker-src 'self' blob:",
            "frame-src 'self' http: https:",
        ].join('; '),
    },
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
