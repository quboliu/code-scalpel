'use client'

export type SiteThemeMode = 'light' | 'dark' | 'system'
export type MarkdownThemeId = 'hf-classic' | 'hf-paper' | 'hf-slate'

export const SITE_THEME_STORAGE_KEY = 'code-scalpel.site-theme'
export const MARKDOWN_THEME_STORAGE_KEY = 'code-scalpel.markdown-theme'

export const DEFAULT_SITE_THEME: SiteThemeMode = 'system'
export const DEFAULT_MARKDOWN_THEME: MarkdownThemeId = 'hf-classic'

export const SITE_THEME_MODES: SiteThemeMode[] = ['light', 'dark', 'system']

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

function isSiteThemeMode(value: string | null): value is SiteThemeMode {
    return value === 'light' || value === 'dark' || value === 'system'
}

function isMarkdownThemeId(value: string | null): value is MarkdownThemeId {
    return value === 'hf-classic' || value === 'hf-paper' || value === 'hf-slate'
}

export function resolveSiteTheme(mode: SiteThemeMode): 'light' | 'dark' {
    if (mode === 'system') {
        return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches
            ? 'dark'
            : 'light'
    }
    return mode
}

export function readSiteThemeState(): { mode: SiteThemeMode; markdownTheme: MarkdownThemeId } {
    if (typeof window === 'undefined') {
        return { mode: DEFAULT_SITE_THEME, markdownTheme: DEFAULT_MARKDOWN_THEME }
    }

    const mode = isSiteThemeMode(window.localStorage.getItem(SITE_THEME_STORAGE_KEY))
        ? window.localStorage.getItem(SITE_THEME_STORAGE_KEY) as SiteThemeMode
        : DEFAULT_SITE_THEME
    const markdownTheme = isMarkdownThemeId(window.localStorage.getItem(MARKDOWN_THEME_STORAGE_KEY))
        ? window.localStorage.getItem(MARKDOWN_THEME_STORAGE_KEY) as MarkdownThemeId
        : DEFAULT_MARKDOWN_THEME

    return { mode, markdownTheme }
}

export function persistSiteTheme(mode: SiteThemeMode, markdownTheme: MarkdownThemeId) {
    if (typeof window === 'undefined') return
    window.localStorage.setItem(SITE_THEME_STORAGE_KEY, mode)
    window.localStorage.setItem(MARKDOWN_THEME_STORAGE_KEY, markdownTheme)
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
