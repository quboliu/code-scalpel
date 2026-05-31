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
// 霞鹜文楷（LXGW WenKai，OFL/MIT 开源可商用）——markdown 显示区域默认楷体；
// 分块 woff2 + unicode-range 懒加载。正字重(400)做正文，Bold(700)让 **加粗**/标题
// 用真 Bold 字形而非浏览器合成的 CJK 伪粗（霞鹜无 500 中黑，正文偏细仍靠细描边补足）。
import 'lxgw-wenkai-webfont/lxgwwenkai-regular.css'
import 'lxgw-wenkai-webfont/lxgwwenkai-bold.css'
import './globals.css'
import '@/styles/obsidian-things-scoped.css'
// 排在 things 之后：把 markdown 渲染区默认字体覆盖为霞鹜文楷
import '@/styles/markdown-kai-font.css'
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
