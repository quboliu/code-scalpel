'use client'

import { MarkdownView } from '@/components/doc-collection/MarkdownView'
import { cn } from '@/lib/utils'
import { paradigmMarkdownForDisplay } from './paradigm-ui'

export function ParadigmMarkdown({
    markdown,
    headingIdPrefix,
    compact = false,
    className,
}: {
    markdown: string
    headingIdPrefix: string
    compact?: boolean
    className?: string
}) {
    return (
        <MarkdownView
            markdown={paradigmMarkdownForDisplay(markdown)}
            headingAnchors
            headingIdPrefix={headingIdPrefix}
            compact={compact}
            fullWidth
            className={cn('paradigm-markdown', className)}
        />
    )
}
