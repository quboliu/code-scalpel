import React, { useMemo } from 'react'
import { ChevronRight } from 'lucide-react'
import { FileIcon } from './file-icon'

interface BreadcrumbNavProps {
    path: string | null
    locale: string
}

export const BreadcrumbNav = React.memo(function BreadcrumbNav({ path, locale }: BreadcrumbNavProps) {
    const segments = useMemo(() => {
        if (!path) return []
        return path.split('/').filter(Boolean)
    }, [path])

    if (!path) {
        return (
            <div className="flex h-[22px] items-center px-3 text-[12px] text-[var(--fb-text-muted)] bg-[var(--fb-bg)]">
                {locale === 'zh' ? '从目录树中选择一个文件' : 'Select a file from the tree'}
            </div>
        )
    }

    const fileName = segments[segments.length - 1] || ''

    return (
        <div className="flex h-[22px] items-center gap-0.5 overflow-x-auto px-3 text-[12px] bg-[var(--fb-bg)] scrollbar-none">
            {segments.map((segment, index) => {
                const isLast = index === segments.length - 1
                return (
                    <span key={index} className="flex shrink-0 items-center gap-0.5">
                        {index > 0 && <ChevronRight className="h-3 w-3 text-[var(--fb-text-muted)]" />}
                        {isLast && <FileIcon name={fileName} className="h-3.5 w-3.5 mr-0.5" />}
                        <span className={`${isLast ? 'text-[var(--fb-text)]' : 'text-[var(--fb-text-muted)] hover:text-[var(--fb-text)] cursor-pointer'}`}>
                            {segment}
                        </span>
                    </span>
                )
            })}
        </div>
    )
})
