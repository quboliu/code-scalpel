'use client'

import { useMemo } from 'react'
import { extractMarkdownHeadings } from '@/components/doc-collection/markdown-headings'
import { MarkdownOutline } from '@/components/doc-collection/MarkdownOutline'

export interface SpaceOutlineHeading {
    id: string
    text: string
    depth: number
}

export function buildMarkdownOutline(content: string, prefix: string) {
    return extractMarkdownHeadings(content, prefix)
}

export function SpaceOutline({
    content,
    headingPrefix,
    activeHeadingId,
    onJump,
}: {
    content: string
    headingPrefix: string
    activeHeadingId?: string
    onJump: (headingId: string) => void
}) {
    const headings = useMemo<SpaceOutlineHeading[]>(() => buildMarkdownOutline(content, headingPrefix), [content, headingPrefix])

    return (
        <MarkdownOutline
            headings={headings}
            activeHeadingId={activeHeadingId}
            emptyLabel="无标题内容"
            ariaLabel="Space markdown outline"
            onJump={(headingId, event) => {
                event.preventDefault()
                onJump(headingId)
            }}
        />
    )
}
