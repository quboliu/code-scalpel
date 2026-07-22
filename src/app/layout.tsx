import type { Metadata } from 'next'
import { cookies, headers } from 'next/headers'
import { JetBrains_Mono, Noto_Sans_SC, Space_Grotesk } from 'next/font/google'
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

// 首页营销页字体（T8-B / P01 #2）：原本由 `src/components/home/shared.tsx` 的
// HOME_GLOBAL_CSS 通过远端 Google Fonts `@import` 拉取，现改为 next/font/google
// 构建期自托管（同源，符合 middleware CSP 的 font-src），变量挂到 <html> 上供
// shared.tsx 的 .cs-font-* 类消费。三者均为可变字体，省略 weight 即取全字重范围。
const fontSpaceGrotesk = Space_Grotesk({
    subsets: ['latin'],
    variable: '--font-space-grotesk',
    display: 'swap',
})
// Noto Sans SC：本仓库 Next 14.2.35 的 next/font/google 类型定义中，该字体
// subset union 仅含 'latin' | 'latin-ext' | 'vietnamese' | 'cyrillic'（T8-B 首轮
// 误写的中文 subset 名不在 union 内，TS2322，已由 Codex typecheck 证实），
// ['latin'] 是其中的类型合法选择。本 lane 未运行 build、未检查 next/font 产物、
// 未做浏览器验证——实际生成的字体资源与 CJK 视觉覆盖留待 Codex 的
// production build 与真实浏览器交付验收，此处不作任何既成事实断言。
const fontNotoSansSC = Noto_Sans_SC({
    subsets: ['latin'],
    variable: '--font-noto-sans-sc',
    display: 'swap',
})
const fontJetBrainsMono = JetBrains_Mono({
    subsets: ['latin'],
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
