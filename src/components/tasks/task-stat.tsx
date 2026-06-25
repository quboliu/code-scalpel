'use client'

import { type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export function TaskStat({
    label,
    value,
    icon: Icon,
    tone = 'text-foreground',
    iconTone = 'text-muted-foreground',
    accent,
}: {
    label: string
    value: string | number
    icon?: LucideIcon
    tone?: string
    iconTone?: string
    accent?: boolean
}) {
    return (
        <div
            className={cn(
                'rounded-xl border bg-card p-4 transition',
                accent ? 'border-primary/30 shadow-sm' : 'border-border'
            )}
        >
            <div className="flex items-center justify-between">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
                {Icon && <Icon className={cn('h-4 w-4', iconTone)} />}
            </div>
            <p className={cn('mt-2 text-2xl font-bold tabular-nums', tone)}>{value}</p>
        </div>
    )
}
