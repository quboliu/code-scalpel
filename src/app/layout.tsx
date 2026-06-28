import type { Metadata } from 'next'
import '@/styles/google-font-Source-Sans-Pro.css'
import '@/styles/google-font-IBM-Plex-Mono.css'
import './globals.css'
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

const themeInitScript = `
(() => {
  try {
    const modeKey = 'code-scalpel.site-theme';
    const mdKey = 'code-scalpel.markdown-theme';
    const mode = ['light', 'dark', 'system'].includes(localStorage.getItem(modeKey) || '')
      ? localStorage.getItem(modeKey)
      : 'system';
    const markdownTheme = ['hf-classic', 'hf-paper', 'hf-slate'].includes(localStorage.getItem(mdKey) || '')
      ? localStorage.getItem(mdKey)
      : 'hf-classic';
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    const resolved = mode === 'system' ? (prefersDark ? 'dark' : 'light') : mode;
    const root = document.documentElement;
    root.classList.toggle('dark', resolved === 'dark');
    root.dataset.theme = resolved;
    root.dataset.themeMode = mode;
    root.dataset.markdownTheme = markdownTheme;
    root.style.colorScheme = resolved;
  } catch (_) {}
})();
`

export default function RootLayout({
    children,
}: {
    children: React.ReactNode
}) {
    return (
        <html lang="en" suppressHydrationWarning>
            <head>
                <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
            </head>
            <body className="bg-background text-foreground" style={{ fontSize: 16 }}>
                <Providers>
                    {children}
                </Providers>
            </body>
        </html>
    )
}
