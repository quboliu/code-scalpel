'use client'

import type { CSSProperties, MouseEvent } from 'react'
import { cn } from '@/lib/utils'
import type { MarkdownHeading } from './markdown-headings'

type OutlineItemStyle = CSSProperties & { '--markdown-outline-indent': string }

export interface MarkdownOutlineProps {
    headings: MarkdownHeading[]
    activeHeadingId?: string
    emptyLabel?: string
    ariaLabel?: string
    className?: string
    onJump: (headingId: string, event: MouseEvent<HTMLAnchorElement>) => void
}

export function MarkdownOutline({
    headings,
    activeHeadingId,
    emptyLabel = 'No outline',
    ariaLabel = 'Markdown outline',
    className,
    onJump,
}: MarkdownOutlineProps) {
    if (headings.length === 0) {
        return <p className="markdown-outline-empty">{emptyLabel}</p>
    }

    return (
        <nav aria-label={ariaLabel} className={cn('markdown-outline-surface', className)}>
            {headings.map((heading) => {
                const active = heading.id === activeHeadingId
                const depth = Math.max(1, Math.min(6, heading.depth))
                return (
                    <a
                        key={heading.id}
                        href={`#${heading.id}`}
                        aria-current={active ? 'location' : undefined}
                        className={cn('markdown-outline-link', active && 'markdown-outline-link-active')}
                        style={{ '--markdown-outline-indent': `${(depth - 1) * 18}px` } as OutlineItemStyle}
                        onClick={(event) => onJump(heading.id, event)}
                    >
                        <span className="markdown-outline-text">{heading.text || 'Untitled'}</span>
                    </a>
                )
            })}
        </nav>
    )
}
