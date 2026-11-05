import type { Metadata } from 'next'
import { cookies, headers } from 'next/headers'
import localFont from 'next/font/local'
import { NextIntlClientProvider } from 'next-intl'
import { getLocale, getMessages } from 'next-intl/server'
import '@/styles/google-font-Source-Sans-Pro.css'
import '@/styles/google-font-IBM-Plex-Mono.css'
import './globals.css'
import '@/styles/markdown-font.css'
import '@/styles/studio-v2.css'
import { Providers } from './providers'
import { THEME_COOKIE, resolveThemePreference } from '@/lib/preferences'
import { cn } from '@/lib/utils'

// Bundle the original OFL fonts so production builds and page loads do not depend on Google Fonts.
const fontSpaceGrotesk = localFont({
    src: '../assets/fonts/SpaceGrotesk[wght].woff2',
    weight: '300 700',
    variable: '--font-space-grotesk',
    display: 'swap',
})
const fontNotoSansSC = localFont({
    src: '../assets/fonts/NotoSansSC[wght].woff2',
    weight: '100 900',
    variable: '--font-noto-sans-sc',
    display: 'swap',
})
const fontJetBrainsMono = localFont({
    src: '../assets/fonts/JetBrainsMono[wght].woff2',
    weight: '100 800',
    variable: '--font-jetbrains-mono',
    display: 'swap',
})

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
    const isDark = theme === 'dark'

    // CSP nonce（task 202607120521 / R3）：middleware 逐请求生成 nonce 并经 x-nonce 请求头
    // 传进来。__cs-config.js 是**外部 script**（运行时注入 API URL 等 env），不是 Next.js
    // 自己的内联脚本，拿不到自动 nonce；而新 CSP 的 'strict-dynamic' 又禁用了 'self' 主机
    // 白名单——不补 nonce 它就会被 CSP 拦掉（我在真实浏览器验证时正是这么发现的：页面能
    // 水合，但 __cs-config.js 被 blocked，隔离栈的运行时 API URL 注入会失效）。
    const nonce = headers().get('x-nonce') ?? undefined

    return (
        <html
            lang={locale}
            className={cn(
                fontSpaceGrotesk.variable,
                fontNotoSansSC.variable,
                fontJetBrainsMono.variable,
                isDark ? 'dark' : undefined
            )}
            data-theme={theme}
            data-theme-mode={theme}
            suppressHydrationWarning
        >
            <head>
                {/* eslint-disable-next-line @next/next/no-sync-scripts */}
                <script src="/__cs-config.js" nonce={nonce}></script>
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
