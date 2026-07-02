/* Ported from code-scalpel's src/components/doc-collection/markdown-surface.ts.
   Composes the `.hf-markdown` surface class + the reader-preference modifier classes
   (.markdown-small / .markdown-fullwidth / .markdown-serif / .markdown-mono /
   .markdown-lines-*) whose CSS lives in app/globals.css. Same modifier names as v1 so the
   ported markdown-font.css rules apply unchanged. */

import { cn } from '@/lib/cn'
import type { MarkdownLineSpacing, MarkdownTypography } from './readerPreferences'

export interface MarkdownSurfaceClassOptions {
  fullWidth?: boolean
  smallText?: boolean
  typography?: MarkdownTypography
  lineSpacing?: MarkdownLineSpacing
  className?: string
}

export function markdownSurfaceClassName({
  fullWidth = false,
  smallText = false,
  typography = 'default',
  lineSpacing = 'normal',
  className,
}: MarkdownSurfaceClassOptions = {}) {
  return cn(
    'hf-markdown markdown-document-surface',
    fullWidth && 'markdown-fullwidth',
    smallText && 'markdown-small',
    typography === 'serif' && 'markdown-serif',
    typography === 'mono' && 'markdown-mono',
    lineSpacing === 'compact' && 'markdown-lines-compact',
    lineSpacing === 'relaxed' && 'markdown-lines-relaxed',
    className,
  )
}
