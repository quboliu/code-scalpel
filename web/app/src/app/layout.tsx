import type { Metadata } from 'next'
import { Manrope, IBM_Plex_Mono } from 'next/font/google'
import './globals.css'
import { Providers } from './providers'

const manrope = Manrope({
    subsets: ['latin'],
    variable: '--font-sans',
    display: 'swap',
})

const plexMono = IBM_Plex_Mono({
    subsets: ['latin'],
    weight: ['400', '500', '600'],
    variable: '--font-mono',
    display: 'swap',
})

export const metadata: Metadata = {
    title: 'Code Scalpel | Semantic Engineering Workspace',
    description: 'Build semantic knowledge graphs from code repositories and explore architecture, dependencies, and call paths.',
}

export default function RootLayout({
    children,
}: {
    children: React.ReactNode
}) {
    return (
        <html lang="en">
            <body className={`${manrope.variable} ${plexMono.variable}`}>
                <Providers>
                    {children}
                </Providers>
            </body>
        </html>
    )
}
