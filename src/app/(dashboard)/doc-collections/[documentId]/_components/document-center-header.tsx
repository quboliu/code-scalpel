'use client'

import { FileText } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { DocumentLineSpacing, DocumentReaderPreferences, DocumentTypography } from './document-detail-model'
import { DocumentReaderStyleMenu } from './document-reader-style-menu'

export function DocumentCenterHeader({
    title,
    preferences,
    outlineOpen,
    rightOpen,
    isOwner,
    onTypographyChange,
    onLineSpacingChange,
    onSmallTextChange,
    onFullWidthChange,
    onOutlineOpenChange,
    onRightOpenChange,
}: {
    title: string
    preferences: DocumentReaderPreferences
    outlineOpen: boolean
    rightOpen: boolean
    isOwner: boolean
    onTypographyChange: (typography: DocumentTypography) => void
    onLineSpacingChange: (lineSpacing: DocumentLineSpacing) => void
    onSmallTextChange: (checked: boolean) => void
    onFullWidthChange: (checked: boolean) => void
    onOutlineOpenChange: (checked: boolean) => void
    onRightOpenChange: (checked: boolean) => void
}) {
    return (
        <header className="flex h-11 shrink-0 items-center border-b border-gray-100 bg-white px-5 dark:border-gray-800 dark:bg-gray-950 lg:px-8">
            <div className={cn('mx-auto flex w-full min-w-0 items-center gap-2 text-[13px] text-gray-500', preferences.fullWidth ? 'max-w-[1120px]' : 'max-w-[820px]')}>
                <FileText className="h-3.5 w-3.5 shrink-0 text-gray-400" strokeWidth={1.8} />
                <span className="min-w-0 flex-1 truncate font-mono text-[12px] text-gray-500" title={title}>{title}</span>
                <DocumentReaderStyleMenu
                    preferences={preferences}
                    outlineOpen={outlineOpen}
                    rightOpen={rightOpen}
                    isOwner={isOwner}
                    onTypographyChange={onTypographyChange}
                    onLineSpacingChange={onLineSpacingChange}
                    onSmallTextChange={onSmallTextChange}
                    onFullWidthChange={onFullWidthChange}
                    onOutlineOpenChange={onOutlineOpenChange}
                    onRightOpenChange={onRightOpenChange}
                />
            </div>
        </header>
    )
}
