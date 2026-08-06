import type { MarkdownLineSpacing, MarkdownTypography } from '@/components/doc-collection/markdown-surface'
import type { DocumentItem } from '@/lib/api'

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error'
export type ViewMode = 'read' | 'edit'
export type DocumentTypography = MarkdownTypography
export type DocumentLineSpacing = MarkdownLineSpacing

export interface DocumentReaderPreferences {
    typography: DocumentTypography
    lineSpacing: DocumentLineSpacing
    smallText: boolean
    fullWidth: boolean
}

export const DOC_HEADING_PREFIX = 'doc-collection-heading-'
const DOC_READER_PREF_STORAGE_KEY = 'code-scalpel.doc-reader-preferences'
export const DEFAULT_DOCUMENT_READER_PREFERENCES: DocumentReaderPreferences = {
    typography: 'default',
    lineSpacing: 'normal',
    smallText: false,
    fullWidth: false,
}

export function readDocumentReaderPreferences(): DocumentReaderPreferences {
    if (typeof window === 'undefined') return DEFAULT_DOCUMENT_READER_PREFERENCES
    try {
        const raw = window.localStorage.getItem(DOC_READER_PREF_STORAGE_KEY)
        if (!raw) return DEFAULT_DOCUMENT_READER_PREFERENCES
        const parsed = JSON.parse(raw) as Partial<DocumentReaderPreferences>
        const typography: DocumentTypography = parsed.typography === 'serif' || parsed.typography === 'mono' ? parsed.typography : 'default'
        const lineSpacing: DocumentLineSpacing = parsed.lineSpacing === 'compact' || parsed.lineSpacing === 'relaxed' ? parsed.lineSpacing : 'normal'
        return {
            typography,
            lineSpacing,
            smallText: parsed.smallText === true,
            fullWidth: parsed.fullWidth === true,
        }
    } catch {
        return DEFAULT_DOCUMENT_READER_PREFERENCES
    }
}

export function writeDocumentReaderPreferences(preferences: DocumentReaderPreferences) {
    if (typeof window === 'undefined') return
    try {
        window.localStorage.setItem(DOC_READER_PREF_STORAGE_KEY, JSON.stringify(preferences))
    } catch {
        // Ignore restricted storage contexts.
    }
}

export function readableDocumentPath(title: string) {
    const clean = (title || 'Untitled').replace(/[\\/\n\r\t]/g, ' ').replace(/\s+/g, ' ').trim() || 'Untitled'
    return clean.toLowerCase().endsWith('.md') ? clean : `${clean}.md`
}

export function countModules(doc: DocumentItem): number {
    const att = doc.attachments || {}
    return ['structure', 'format', 'reasoning'].filter(
        (key) => typeof att[key] === 'string' && (att[key] as string).trim().length > 0,
    ).length
}
