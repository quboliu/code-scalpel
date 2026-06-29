import type { Metadata } from 'next'
import { cookies, headers } from 'next/headers'
import '@/styles/google-font-Source-Sans-Pro.css'
import '@/styles/google-font-IBM-Plex-Mono.css'
import './globals.css'
import '@/styles/markdown-font.css'
import { Providers } from './providers'
import {
    LOCALE_COOKIE,
    MARKDOWN_THEME_COOKIE,
    THEME_COOKIE,
    resolveLocalePreference,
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

export default function RootLayout({
    children,
}: {
    children: React.ReactNode
}) {
    const cookieStore = cookies()
    const locale = resolveLocalePreference(
        cookieStore.get(LOCALE_COOKIE)?.value,
        headers().get('accept-language'),
    )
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
            <body className="bg-white text-black dark:bg-gray-950 dark:text-gray-100" style={{ fontSize: 16 }}>
                <Providers initialLocale={locale}>
                    {children}
                </Providers>
            </body>
        </html>
    )
}
