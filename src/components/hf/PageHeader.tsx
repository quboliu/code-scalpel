import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface PageHeaderProps {
    title: ReactNode
    count?: ReactNode
    description?: ReactNode
    action?: ReactNode
    className?: string
}

export function PageHeader({ title, count, description, action, className }: PageHeaderProps) {
    return (
        <header className={cn('flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between', className)}>
            <div className="min-w-0">
                <div className="flex min-w-0 flex-wrap items-baseline gap-2 text-lg">
                    <h1 className="truncate font-semibold text-gray-950 dark:text-gray-100">{title}</h1>
                    {count !== undefined && count !== null && (
                        <span className="text-sm font-normal text-gray-400">{count}</span>
                    )}
                </div>
                {description && (
                    <p className="mt-1 max-w-2xl text-sm text-gray-500 dark:text-gray-400">{description}</p>
                )}
            </div>
            {action && <div className="flex shrink-0 items-center sm:justify-end">{action}</div>}
        </header>
    )
}
