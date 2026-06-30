import { cn } from '@/lib/utils'

export type MarkdownTypography = 'default' | 'serif' | 'mono'
export type MarkdownLineSpacing = 'compact' | 'normal' | 'relaxed'

export const MARKDOWN_TEXT_FONT =
    '"Inter", ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif'
export const MARKDOWN_MONO_FONT =
    '"Maple Mono", "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'
export const MARKDOWN_SOURCE_FONT_SIZE = 16
export const MARKDOWN_SOURCE_LINE_HEIGHT = 27

export interface MarkdownSurfaceClassOptions {
    compact?: boolean
    fullWidth?: boolean
    smallText?: boolean
    typography?: MarkdownTypography
    lineSpacing?: MarkdownLineSpacing
    className?: string
}

export function markdownSurfaceClassName({
    compact = false,
    fullWidth = false,
    smallText = false,
    typography = 'default',
    lineSpacing = 'normal',
    className,
}: MarkdownSurfaceClassOptions = {}) {
    return cn(
        'hf-markdown markdown-theme-shell markdown-document-surface',
        compact && 'markdown-compact-surface',
        fullWidth && 'markdown-fullwidth',
        smallText && 'markdown-small',
        typography === 'serif' && 'markdown-serif',
        typography === 'mono' && 'markdown-mono',
        lineSpacing === 'compact' && 'markdown-lines-compact',
        lineSpacing === 'relaxed' && 'markdown-lines-relaxed',
        className,
    )
}

export function markdownEditorSurfaceClassName(className?: string) {
    return cn('hf-markdown markdown-theme-shell markdown-document-surface markdown-source-editor-surface markdown-fullwidth', className)
}
