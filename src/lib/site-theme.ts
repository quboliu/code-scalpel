import {
    DEFAULT_COLOR_THEME,
    DEFAULT_MARKDOWN_THEME,
    MARKDOWN_THEME_COOKIE,
    THEME_COOKIE,
    readBrowserCookie,
    resolveMarkdownThemePreference,
    resolveThemePreference,
    writeBrowserPreferenceCookie,
    type ColorTheme,
    type MarkdownThemeId,
} from '@/lib/preferences'

export type SiteThemeMode = ColorTheme
export type { MarkdownThemeId }
export { DEFAULT_MARKDOWN_THEME }

export const MARKDOWN_THEME_OPTIONS: Array<{
    id: MarkdownThemeId
    labelKey: string
    swatches: string[]
}> = [
    {
        id: 'hf-classic',
        labelKey: 'nav.markdownThemeClassic',
        swatches: ['#ffcc4d', '#2563eb', '#f3f4f6'],
    },
    {
        id: 'hf-paper',
        labelKey: 'nav.markdownThemePaper',
        swatches: ['#f59e0b', '#0f766e', '#fff7ed'],
    },
    {
        id: 'hf-slate',
        labelKey: 'nav.markdownThemeSlate',
        swatches: ['#818cf8', '#22d3ee', '#111827'],
    },
]

export function resolveSiteTheme(mode: SiteThemeMode): 'light' | 'dark' {
    return mode
}

export function readSiteThemeState(): { mode: SiteThemeMode; markdownTheme: MarkdownThemeId } {
    if (typeof window === 'undefined') {
        return { mode: DEFAULT_COLOR_THEME, markdownTheme: DEFAULT_MARKDOWN_THEME }
    }

    const mode = resolveThemePreference(readBrowserCookie(THEME_COOKIE))
    const markdownTheme = resolveMarkdownThemePreference(readBrowserCookie(MARKDOWN_THEME_COOKIE))

    return { mode, markdownTheme }
}

export function persistSiteTheme(mode: SiteThemeMode, markdownTheme: MarkdownThemeId) {
    if (typeof window === 'undefined') return
    writeBrowserPreferenceCookie(THEME_COOKIE, mode)
    writeBrowserPreferenceCookie(MARKDOWN_THEME_COOKIE, markdownTheme)
    try {
        window.localStorage.removeItem('code-scalpel.site-theme')
        window.localStorage.removeItem('code-scalpel.markdown-theme')
    } catch {
        // Ignore storage access failures in restricted browser contexts.
    }
}

export function applySiteTheme({ mode, markdownTheme }: { mode: SiteThemeMode; markdownTheme: MarkdownThemeId }) {
    if (typeof document === 'undefined') return resolveSiteTheme(mode)

    const resolved = resolveSiteTheme(mode)
    const root = document.documentElement
    root.classList.toggle('dark', resolved === 'dark')
    root.dataset.theme = resolved
    root.dataset.themeMode = mode
    root.dataset.markdownTheme = markdownTheme
    root.style.colorScheme = resolved
    return resolved
}
