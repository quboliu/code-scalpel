/** @type {import('next').NextConfig} */
const nextConfig = {
    // Enable standalone output for Docker
    output: 'standalone',

    // Transpile Excalidraw packages (they use ESM + browser APIs)
    transpilePackages: ['@excalidraw/excalidraw', '@excalidraw/mermaid-to-excalidraw'],

    // Environment variables
    env: {
        NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080',
    },

    // Disable x-powered-by header
    poweredByHeader: false,

    // Route redirects for backward compatibility
    async redirects() {
        return [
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
}

module.exports = nextConfig
