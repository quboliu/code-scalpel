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
        <header className={cn('flex flex-col gap-3 border-b border-black/[0.06] pb-4 sm:flex-row sm:items-start sm:justify-between', className)}>
            <div className="min-w-0">
                <div className="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
                    <h1 className="truncate text-2xl font-bold tracking-tight text-foreground">{title}</h1>
                    {count !== undefined && count !== null && (
                        <span className="text-sm font-normal text-neutral-500">{count}</span>
                    )}
                </div>
                {description && (
                    <p className="mt-1 max-w-2xl text-sm leading-6 text-neutral-500">{description}</p>
                )}
            </div>
            {action && <div className="flex shrink-0 items-center sm:justify-end">{action}</div>}
        </header>
    )
}
