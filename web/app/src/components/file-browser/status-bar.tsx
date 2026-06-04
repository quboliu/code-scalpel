import React from 'react'
import { GitBranch } from 'lucide-react'
import { humanizeBytes } from './utils'
import { extToLanguage, filenameToLanguage } from './constants'

interface StatusBarProps {
    fileName: string | null
    extension: string | null
    fileSize: number | null
    totalLines: number | null
    cursorLine: number
    cursorColumn: number
    projectName: string | null
    locale: string
}

export const StatusBar = React.memo(function StatusBar({
    fileName,
    extension,
    fileSize,
    totalLines,
    cursorLine,
    cursorColumn,
    projectName,
    locale,
}: StatusBarProps) {
    const language = fileName
        ? filenameToLanguage(fileName) || (extension ? extToLanguage(extension) : 'plaintext')
        : null

    return (
        <div className="flex h-[22px] shrink-0 items-center justify-between border-t border-[var(--fb-border)] bg-[var(--fb-bg-status)] px-2 text-[12px] text-[var(--fb-text-status)]">
            {/* Left section */}
            <div className="flex items-center gap-3">
                {projectName && (
                    <span className="flex items-center gap-1">
                        <span className="h-1.5 w-1.5 rounded-full bg-[var(--fb-indicator)]" aria-hidden />
                        <GitBranch className="h-3.5 w-3.5" />
                        <span className="max-w-[200px] truncate">{projectName}</span>
                    </span>
                )}
            </div>

            {/* Right section */}
            <div className="flex items-center gap-3">
                {fileName && (
                    <>
                        <span>
                            Ln {cursorLine}, Col {cursorColumn}
                        </span>
                        {totalLines !== null && (
                            <span>
                                {totalLines} {locale === 'zh' ? '行' : 'lines'}
                            </span>
                        )}
                        <span>UTF-8</span>
                        {language && language !== 'plaintext' && (
                            <span className="capitalize">{language}</span>
                        )}
                        {fileSize !== null && (
                            <span>{humanizeBytes(fileSize)}</span>
                        )}
                    </>
                )}
            </div>
        </div>
    )
})
