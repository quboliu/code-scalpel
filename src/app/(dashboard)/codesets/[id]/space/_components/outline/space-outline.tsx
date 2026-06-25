'use client'

import { useMemo } from 'react'
import { extractMarkdownHeadings } from '@/components/doc-collection/markdown-headings'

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

    if (headings.length === 0) {
        return <p className="p-3 text-xs text-muted-foreground">无标题内容</p>
    }

    return (
        <div className="space-y-1 p-2 text-xs">
            {headings.map((item) => (
                <button
                    key={item.id}
                    type="button"
                    className={`block w-full truncate rounded px-2 py-1 text-left transition-colors ${item.id === activeHeadingId ? 'bg-primary/10 text-primary' : 'hover:bg-muted'}`}
                    style={{ paddingLeft: `${8 + Math.max(0, item.depth - 1) * 10}px` }}
                    onClick={() => onJump(item.id)}
                >
                    {item.text || 'Untitled'}
                </button>
            ))}
        </div>
    )
}
