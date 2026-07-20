'use client'

import type { ReactNode } from 'react'
import { AlertCircle, AlertTriangle } from 'lucide-react'

import { cn } from '@/lib/utils'

export interface TaskDataHealthNoticeProps {
    variant: 'unavailable' | 'stale'
    children: ReactNode
    testId?: string
    className?: string
}

export function TaskDataHealthNotice({ variant, children, testId, className }: TaskDataHealthNoticeProps) {
    const Icon = variant === 'unavailable' ? AlertCircle : AlertTriangle
    return (
        <div
            role={variant === 'unavailable' ? 'alert' : 'status'}
            aria-atomic="true"
            data-testid={testId}
            className={cn(
                variant === 'unavailable'
                    ? 'flex items-start gap-2 rounded-lg border border-red-200/80 bg-red-50/80 px-3 py-2 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200'
                    : 'flex items-start gap-2 rounded-lg border border-amber-200/80 bg-amber-50/80 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200',
                className,
            )}
        >
            <Icon aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {children}
        </div>
    )
}
