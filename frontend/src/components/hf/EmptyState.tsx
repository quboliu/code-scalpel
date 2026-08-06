import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface EmptyStateProps {
    icon?: ReactNode
    title: ReactNode
    description?: ReactNode
    action?: ReactNode
    className?: string
}

export function EmptyState({ icon, title, description, action, className }: EmptyStateProps) {
    return (
        <div className={cn('flex flex-col items-center justify-center rounded-xl border border-dashed border-black/[0.08] bg-neutral-50/70 px-6 py-14 text-center', className)}>
            {icon && <div className="mb-4 text-neutral-400">{icon}</div>}
            <h2 className="text-base font-semibold text-foreground">{title}</h2>
            {description && <p className="mt-1 max-w-md text-sm leading-6 text-neutral-500">{description}</p>}
            {action && <div className="mt-5">{action}</div>}
        </div>
    )
}
