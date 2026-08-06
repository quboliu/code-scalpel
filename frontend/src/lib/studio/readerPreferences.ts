/* Reading-experience preferences (typography / line-spacing / small-text / full-width /
   outline), ported from code-scalpel's ProfileReaderPreferences in
   src/app/(dashboard)/codesets/[id]/page.tsx. Persisted to localStorage so the Studio
   markdown reader remembers the user's choice across sessions, exactly like v1's Profile
   reader. */

export type MarkdownTypography = 'default' | 'serif' | 'mono'
export type MarkdownLineSpacing = 'compact' | 'normal' | 'relaxed'

export interface StudioReaderPreferences {
  typography: MarkdownTypography
  lineSpacing: MarkdownLineSpacing
  smallText: boolean
  fullWidth: boolean
  outlineOpen: boolean
}

export const DEFAULT_READER_PREFERENCES: StudioReaderPreferences = {
  typography: 'default',
  lineSpacing: 'normal',
  smallText: false,
  fullWidth: false,
  outlineOpen: true,
}

const STORAGE_KEY = 'code-scalpel.studio-reader-preferences'

export function readReaderPreferences(): StudioReaderPreferences {
  if (typeof window === 'undefined') return DEFAULT_READER_PREFERENCES
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_READER_PREFERENCES
    const parsed = JSON.parse(raw) as Partial<StudioReaderPreferences>
    const typography: MarkdownTypography =
      parsed.typography === 'serif' || parsed.typography === 'mono' ? parsed.typography : 'default'
    const lineSpacing: MarkdownLineSpacing =
      parsed.lineSpacing === 'compact' || parsed.lineSpacing === 'relaxed' ? parsed.lineSpacing : 'normal'
    return {
      typography,
      lineSpacing,
      smallText: parsed.smallText === true,
      fullWidth: parsed.fullWidth === true,
      outlineOpen: parsed.outlineOpen !== false,
    }
  } catch {
    return DEFAULT_READER_PREFERENCES
  }
}

export function writeReaderPreferences(preferences: StudioReaderPreferences) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences))
  } catch {
    // ignore quota / privacy-mode failures
  }
}
