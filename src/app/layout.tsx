import type { Metadata } from 'next'
import '@/styles/google-font-Source-Sans-Pro.css'
import '@/styles/google-font-IBM-Plex-Mono.css'
import './globals.css'
import '@/styles/obsidian-things-scoped.css'
import '@/styles/markdown-font.css'
import { Providers } from './providers'

export const metadata: Metadata = {
    title: 'Code Scalpel',
    description: 'Build semantic knowledge graphs from code repositories and explore architecture, dependencies, and call paths.',
    icons: {
        icon: '/favicon.ico',
        apple: '/apple-touch-icon.png',
    },
}

export default function RootLayout({
    children,
}: {
    children: React.ReactNode
}) {
    return (
        <html lang="en">
            <body className="bg-white text-black dark:bg-gray-950 dark:text-gray-100" style={{ fontSize: 16 }}>
                <Providers>
                    {children}
                </Providers>
            </body>
        </html>
    )
}
