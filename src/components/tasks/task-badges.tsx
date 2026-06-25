'use client'

import { Activity, Bot, Cpu, IdCard, MessageSquare, Repeat, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'
import { type TaskKind, type NormalizedStatus, statusTone } from '@/lib/tasks/types'

export const KIND_META: Record<
    TaskKind,
    { icon: LucideIcon; labelKey: string; tone: string; dot: string }
> = {
    analysis: {
        icon: Activity,
        labelKey: 'tasks.kind.analysis',
        tone: 'bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300',
        dot: 'bg-blue-500',
    },
    generation: {
        icon: Bot,
        labelKey: 'tasks.kind.generation',
        tone: 'bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300',
        dot: 'bg-violet-500',
    },
    agent: {
        icon: Cpu,
        labelKey: 'tasks.kind.agent',
        tone: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300',
        dot: 'bg-cyan-500',
    },
    'profile-card': {
        icon: IdCard,
        labelKey: 'tasks.kind.profileCard',
        tone: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300',
        dot: 'bg-amber-500',
    },
    qa: {
        icon: MessageSquare,
        labelKey: 'tasks.kind.qa',
        tone: 'bg-teal-100 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300',
        dot: 'bg-teal-500',
    },
    routine: {
        icon: Repeat,
        labelKey: 'tasks.kind.routine',
        tone: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
        dot: 'bg-emerald-500',
    },
}

export function TaskKindBadge({ kind, className }: { kind: TaskKind; className?: string }) {
    const { t } = useI18n()
    const meta = KIND_META[kind]
    const Icon = meta.icon
    return (
        <span
            className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium',
                meta.tone,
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
