/** @type {import('next').NextConfig} */
const nextConfig = {
    // Enable standalone output for Docker
    output: 'standalone',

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
            {
                source: '/graph-db',
                destination: '/codesets',
                permanent: true,
            },
            {
                source: '/graph-db/:codesetId/:path*',
                destination: '/codesets/:codesetId/:path*',
                permanent: true,
            },
            {
                source: '/graph-db/:codesetId',
                destination: '/codesets/:codesetId/graph',
                permanent: true,
            },
        ]
    },
}

module.exports = nextConfig
