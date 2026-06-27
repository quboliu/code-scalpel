'use client'

import { cn } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'
import { type TaskKind, type NormalizedStatus, statusTone } from '@/lib/tasks/types'
import { getTaskKindMeta } from '@/lib/tasks/task-kind-registry'

export function TaskKindBadge({ kind, className }: { kind: TaskKind; className?: string }) {
    const { t } = useI18n()
    const meta = getTaskKindMeta(kind)
    const Icon = meta.icon
    return (
        <span
            className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium',
                meta.badgeToneClassName,
                className
            )}
        >
            <Icon className="h-3.5 w-3.5" />
            {t(meta.labelKey)}
        </span>
    )
}

export function TaskStatusBadge({
    status,
    rawStatus,
    className,
}: {
    status: NormalizedStatus
    rawStatus?: string
    className?: string
}) {
    const { t } = useI18n()
    const key = `tasks.status.${status}`
    const translated = t(key)
    const label = translated === key ? rawStatus || status : translated
    return (
        <span
            className={cn(
                'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold',
                statusTone(status),
                className
            )}
        >
            {status === 'running' && (
                <span className="relative flex h-1.5 w-1.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-current opacity-60" />
                    <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-current" />
                </span>
            )}
            {label}
        </span>
    )
}
