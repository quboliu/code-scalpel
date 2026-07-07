import type { MarkdownLineSpacing, MarkdownTypography } from '@/components/doc-collection/markdown-surface'

const PROFILE_READER_PREF_STORAGE_KEY = 'code-scalpel.profile-reader-preferences'

export type ProfileTypography = MarkdownTypography
export type ProfileLineSpacing = MarkdownLineSpacing

export interface ProfileReaderPreferences {
    typography: ProfileTypography
    lineSpacing: ProfileLineSpacing
    smallText: boolean
    fullWidth: boolean
}

export const DEFAULT_PROFILE_READER_PREFERENCES: ProfileReaderPreferences = {
    typography: 'default',
    lineSpacing: 'normal',
    smallText: false,
    fullWidth: false,
}

export function readProfileReaderPreferences(): ProfileReaderPreferences {
    if (typeof window === 'undefined') return DEFAULT_PROFILE_READER_PREFERENCES
    try {
        const raw = window.localStorage.getItem(PROFILE_READER_PREF_STORAGE_KEY)
        if (!raw) return DEFAULT_PROFILE_READER_PREFERENCES
        const parsed = JSON.parse(raw) as Partial<ProfileReaderPreferences>
        const typography: ProfileTypography = parsed.typography === 'serif' || parsed.typography === 'mono' ? parsed.typography : 'default'
        const lineSpacing: ProfileLineSpacing = parsed.lineSpacing === 'compact' || parsed.lineSpacing === 'relaxed' ? parsed.lineSpacing : 'normal'
        return {
            typography,
            lineSpacing,
            smallText: parsed.smallText === true,
            fullWidth: parsed.fullWidth === true,
        }
    } catch {
        return DEFAULT_PROFILE_READER_PREFERENCES
    }
}

export function writeProfileReaderPreferences(preferences: ProfileReaderPreferences) {
    if (typeof window === 'undefined') return
    try {
        window.localStorage.setItem(PROFILE_READER_PREF_STORAGE_KEY, JSON.stringify(preferences))
    } catch {
        // Ignore restricted storage contexts; the reader still works for this session.
    }
}
