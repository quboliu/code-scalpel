export const LOCALES = ['en', 'zh'] as const
export type Locale = (typeof LOCALES)[number]
export const DEFAULT_LOCALE: Locale = 'en'

export const LOCALE_COOKIE = 'cs_lang'
export const THEME_COOKIE = 'cs_theme'
export const MARKDOWN_THEME_COOKIE = 'cs_markdown_theme'
export const PREFERENCE_MAX_AGE = 60 * 60 * 24 * 365

export type ColorTheme = 'light' | 'dark'
export const DEFAULT_COLOR_THEME: ColorTheme = 'light'

export type MarkdownThemeId = 'hf-classic' | 'hf-paper' | 'hf-slate'
export const DEFAULT_MARKDOWN_THEME: MarkdownThemeId = 'hf-classic'

export function isLocale(value: string | null | undefined): value is Locale {
    return value === 'en' || value === 'zh'
}

export function resolveLocalePreference(value: string | null | undefined, acceptLanguage?: string | null): Locale {
    if (isLocale(value)) return value
    return (acceptLanguage || '').toLowerCase().trim().startsWith('zh') ? 'zh' : DEFAULT_LOCALE
}

export function isColorTheme(value: string | null | undefined): value is ColorTheme {
    return value === 'light' || value === 'dark'
}

export function resolveThemePreference(value: string | null | undefined): ColorTheme {
    return isColorTheme(value) ? value : DEFAULT_COLOR_THEME
}

export function isMarkdownThemeId(value: string | null | undefined): value is MarkdownThemeId {
    return value === 'hf-classic' || value === 'hf-paper' || value === 'hf-slate'
}

export function resolveMarkdownThemePreference(value: string | null | undefined): MarkdownThemeId {
    return isMarkdownThemeId(value) ? value : DEFAULT_MARKDOWN_THEME
}

export function readCookieValue(name: string, cookieHeader: string | null | undefined): string | null {
    if (!cookieHeader) return null
    const prefix = `${name}=`
    const part = cookieHeader
        .split(';')
        .map((item) => item.trim())
        .find((item) => item.startsWith(prefix))
    if (!part) return null
    return decodeURIComponent(part.slice(prefix.length))
}

export function readBrowserCookie(name: string): string | null {
    if (typeof document === 'undefined') return null
    return readCookieValue(name, document.cookie)
}

export function serializePreferenceCookie(name: string, value: string, maxAge = PREFERENCE_MAX_AGE) {
    return `${name}=${encodeURIComponent(value)}; path=/; max-age=${maxAge}; samesite=lax`
}

export function writeBrowserPreferenceCookie(name: string, value: string, maxAge = PREFERENCE_MAX_AGE) {
    if (typeof document === 'undefined') return
    document.cookie = serializePreferenceCookie(name, value, maxAge)
}
