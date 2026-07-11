import {
    DEFAULT_COLOR_THEME,
    THEME_COOKIE,
    readBrowserCookie,
    resolveThemePreference,
    writeBrowserPreferenceCookie,
    type ColorTheme,
} from '@/lib/preferences'

export type SiteThemeMode = ColorTheme

export function resolveSiteTheme(mode: SiteThemeMode): 'light' | 'dark' {
    return mode
}

export function readSiteThemeState(): { mode: SiteThemeMode } {
    if (typeof window === 'undefined') {
        return { mode: DEFAULT_COLOR_THEME }
    }

    return { mode: resolveThemePreference(readBrowserCookie(THEME_COOKIE)) }
}

export function persistSiteTheme(mode: SiteThemeMode) {
    if (typeof window === 'undefined') return
    writeBrowserPreferenceCookie(THEME_COOKIE, mode)
    try {
        window.localStorage.removeItem('code-scalpel.site-theme')
    } catch {
        // Ignore storage access failures in restricted browser contexts.
    }
}

export function applySiteTheme({ mode }: { mode: SiteThemeMode }) {
    if (typeof document === 'undefined') return resolveSiteTheme(mode)

    const resolved = resolveSiteTheme(mode)
    const root = document.documentElement
    root.classList.toggle('dark', resolved === 'dark')
    root.dataset.theme = resolved
    root.dataset.themeMode = mode
    root.style.colorScheme = resolved
    return resolved
}
