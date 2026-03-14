import type { Metadata } from 'next'
import { Inter } from 'next/font/google'
import '@fontsource/maple-mono/400.css'
import '@fontsource/maple-mono/500.css'
import '@fontsource/maple-mono/600.css'
import '@fontsource/maple-mono/700.css'
import './globals.css'
import { Providers } from './providers'

const inter = Inter({
    subsets: ['latin'],
    variable: '--font-sans',
    display: 'swap',
})

export const metadata: Metadata = {
    title: 'Code Scalpel',
    description: 'Build semantic knowledge graphs from code repositories and explore architecture, dependencies, and call paths.',
    icons: {
        icon: '/favicon.svg',
    },
}

export default function RootLayout({
    children,
}: {
    children: React.ReactNode
}) {
    return (
        <html lang="en">
            <body className={`${inter.variable} font-sans`}>
                <Providers>
                    {children}
                </Providers>
            </body>
        </html>
    )
}
