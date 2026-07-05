import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { NextIntlClientProvider } from 'next-intl'
import { getLocale, getMessages } from 'next-intl/server'
import '@/styles/google-font-Source-Sans-Pro.css'
import '@/styles/google-font-IBM-Plex-Mono.css'
import './globals.css'
import '@/styles/markdown-font.css'
import '@/styles/studio-v2.css'
import { Providers } from './providers'
import {
    MARKDOWN_THEME_COOKIE,
    THEME_COOKIE,
    resolveMarkdownThemePreference,
    resolveThemePreference,
} from '@/lib/preferences'

export const metadata: Metadata = {
    title: 'Code Scalpel',
    description: 'Build semantic knowledge graphs from code repositories and explore architecture, dependencies, and call paths.',
    icons: {
        icon: '/favicon.ico',
        apple: '/apple-touch-icon.png',
    },
}

export default async function RootLayout({
    children,
}: {
    children: React.ReactNode
}) {
    const locale = await getLocale()
    const messages = await getMessages()
    const cookieStore = cookies()
    const theme = resolveThemePreference(cookieStore.get(THEME_COOKIE)?.value)
    const markdownTheme = resolveMarkdownThemePreference(cookieStore.get(MARKDOWN_THEME_COOKIE)?.value)
    const isDark = theme === 'dark'

    return (
        <html
            lang={locale}
            className={isDark ? 'dark' : undefined}
            data-theme={theme}
            data-theme-mode={theme}
            data-markdown-theme={markdownTheme}
            suppressHydrationWarning
        >
            <head>
                {/* eslint-disable-next-line @next/next/no-sync-scripts */}
                <script src="/__cs-config.js"></script>
            </head>
            <body className="bg-white text-black dark:bg-gray-950 dark:text-gray-100" style={{ fontSize: 16 }}>
                <NextIntlClientProvider locale={locale} messages={messages}>
                    <Providers>
                        {children}
                    </Providers>
                </NextIntlClientProvider>
            </body>
        </html>
    )
}
