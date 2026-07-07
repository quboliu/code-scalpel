'use client'

import { memo, type MouseEvent, type RefObject } from 'react'

import { MarkdownView } from '@/components/doc-collection/MarkdownView'
import { cn } from '@/lib/utils'

import { PROFILE_HEADING_PREFIX } from './profile-source-utils'
import type { ProfileReaderPreferences } from './profile-reader-preferences'

interface ProfileMarkdownArticleProps {
    markdown: string
    fileLinkBase: string
    readerPreferences: ProfileReaderPreferences
    articleWidthClassName: string
    scrollContainerRef: RefObject<HTMLDivElement>
    markdownBodyRef: RefObject<HTMLDivElement>
    onFileReferenceClick: (ref: { path: string; line?: number }, event: MouseEvent<HTMLAnchorElement>) => void
}

export const ProfileMarkdownArticle = memo(function ProfileMarkdownArticle({
    markdown,
    fileLinkBase,
    readerPreferences,
    articleWidthClassName,
    scrollContainerRef,
    markdownBodyRef,
    onFileReferenceClick,
}: ProfileMarkdownArticleProps) {
    return (
        <div ref={scrollContainerRef} className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain bg-white">
            <article className={cn('mx-auto w-full px-5 py-8 lg:px-8', articleWidthClassName)}>
                <div ref={markdownBodyRef}>
                    <MarkdownView
                        markdown={markdown}
                        fullWidth
                        typography={readerPreferences.typography}
                        lineSpacing={readerPreferences.lineSpacing}
                        smallText={readerPreferences.smallText}
                        headingAnchors
                        headingIdPrefix={PROFILE_HEADING_PREFIX}
                        fileLinkBase={fileLinkBase}
                        onFileReferenceClick={onFileReferenceClick}
                    />
                </div>
            </article>
        </div>
    )
})
