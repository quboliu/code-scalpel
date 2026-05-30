import type { Metadata } from 'next'
import '@fontsource/source-sans-pro/400.css'
import '@fontsource/source-sans-pro/600.css'
import '@fontsource/source-sans-pro/700.css'
import '@fontsource/noto-sans-sc/400.css'
import '@fontsource/noto-sans-sc/500.css'
import '@fontsource/noto-sans-sc/600.css'
import '@fontsource/maple-mono/400.css'
import '@fontsource/maple-mono/500.css'
import '@fontsource/maple-mono/600.css'
import '@fontsource/maple-mono/700.css'
import '@fontsource/cormorant/500-italic.css'
import '@fontsource/cormorant/600-italic.css'
import './globals.css'
import '@/styles/obsidian-things-scoped.css'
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
            <body className="font-sans">
                <Providers>
                    {children}
                </Providers>
            </body>
        </html>
    )
}
