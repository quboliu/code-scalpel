'use client'

import { FileText } from 'lucide-react'

import { cn } from '@/lib/utils'

import { ProfileReaderStyleMenu } from './ProfileReaderStyleMenu'
import { readableProfilePath } from './profile-source-utils'
import type { ProfileLineSpacing, ProfileReaderPreferences, ProfileTypography } from './profile-reader-preferences'

export function ProfileDocumentHeader({
    path,
    preferences,
    outlineOpen,
    sourceOpen,
    onTypographyChange,
    onLineSpacingChange,
    onSmallTextChange,
    onFullWidthChange,
    onOutlineOpenChange,
    onSourceOpenChange,
}: {
    path?: string
    preferences: ProfileReaderPreferences
    outlineOpen: boolean
    sourceOpen: boolean
    onTypographyChange: (typography: ProfileTypography) => void
    onLineSpacingChange: (lineSpacing: ProfileLineSpacing) => void
    onSmallTextChange: (checked: boolean) => void
    onFullWidthChange: (checked: boolean) => void
    onOutlineOpenChange: (checked: boolean) => void
    onSourceOpenChange: (checked: boolean) => void
}) {
    const displayPath = readableProfilePath(path)
    return (
        <header className="flex h-11 shrink-0 items-center border-b border-[var(--fb-border)] bg-white px-5 lg:px-8">
            <div className={cn('mx-auto flex w-full min-w-0 items-center gap-2 text-[13px] text-gray-500', preferences.fullWidth ? 'max-w-[1120px]' : 'max-w-[820px]')}>
                <FileText className="h-3.5 w-3.5 shrink-0 text-gray-400" strokeWidth={1.8} />
                <span className="min-w-0 flex-1 truncate font-mono text-[12px] text-gray-500" title={displayPath}>{displayPath}</span>
                <ProfileReaderStyleMenu
                    preferences={preferences}
                    outlineOpen={outlineOpen}
                    sourceOpen={sourceOpen}
                    onTypographyChange={onTypographyChange}
                    onLineSpacingChange={onLineSpacingChange}
                    onSmallTextChange={onSmallTextChange}
                    onFullWidthChange={onFullWidthChange}
                    onOutlineOpenChange={onOutlineOpenChange}
                    onSourceOpenChange={onSourceOpenChange}
                />
            </div>
        </header>
    )
}
