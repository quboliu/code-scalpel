'use client'

import { MarkdownView } from '@/components/doc-collection/MarkdownView'
import { cn } from '@/lib/utils'
import { paradigmMarkdownForDisplay } from './paradigm-ui'

export function ParadigmMarkdown({
    markdown,
    headingIdPrefix,
    compact = false,
    className,
    dedupeTitle,
}: {
    markdown: string
    headingIdPrefix: string
    compact?: boolean
    className?: string
    /** 传入页头标题：正文首个同名 H1 会被剥离，消除双重大标题。 */
    dedupeTitle?: string
}) {
    return (
        <MarkdownView
            markdown={paradigmMarkdownForDisplay(markdown, { dedupeTitle })}
            headingAnchors
            headingIdPrefix={headingIdPrefix}
            compact={compact}
            fullWidth
            className={cn('paradigm-markdown', className)}
        />
    )
}
