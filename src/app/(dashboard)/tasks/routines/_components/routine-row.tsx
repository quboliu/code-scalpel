'use client'

import type { ReactNode } from 'react'
import Link from 'next/link'
import { AlertTriangle, Clock3, GitFork, Pause, Play, Repeat, Trash2, Zap } from 'lucide-react'
import type { Routine } from '@/lib/api'
import { useI18n, type Locale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { StatusStrip, type StatusCell } from '@/components/viz/StatusStrip'
import { fmtDate, originTone, routineKindLabel, routineOriginLabel, routineStateLabel, stateTone } from './routines-model'

export function RoutineRow({
    routine,
    locale,
    currentUserId,
    onFork,
    forkPending,
    onTrigger,
    triggerPending,
    onToggleState,
    statePending,
    onDelete,
    deletePending,
    runCells,
}: {
    routine: Routine
    locale: Locale
    currentUserId?: string
    onFork: () => void
    forkPending: boolean
    onTrigger: () => void
    triggerPending: boolean
    onToggleState: () => void
    statePending: boolean
    onDelete: () => void
    deletePending: boolean
    runCells: StatusCell[]
}) {
    const { t } = useI18n()
    const canFork = routine.visibility === 'public' && currentUserId && routine.owner_id !== currentUserId

    return (
        <article className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-neutral-50/80">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-emerald-100 bg-emerald-50 text-emerald-700">
                <Repeat className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                    <Link href={`/tasks/routines/${routine.id}`} className="truncate text-[15px] font-semibold text-neutral-950 hover:text-primary">
                        {routine.name}
                    </Link>
                    {runCells.length > 0 ? <StatusStrip cells={runCells} max={20} /> : null}
                    <Badge className={originTone(routine.origin)}>{routineOriginLabel(routine.origin, t)}</Badge>
                    <Badge className="bg-neutral-100 text-neutral-600">{routineKindLabel(routine.kind, t)}</Badge>
                    <Badge className={stateTone(routine.state)}>{routineStateLabel(routine.state, t)}</Badge>
                    {routine.consecutive_failures > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                            <AlertTriangle className="h-3 w-3" />
                            {t('tasks.routines.failureCount', { count: routine.consecutive_failures })}
                        </span>
                    )}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-neutral-500">
                    <span className="inline-flex items-center gap-1">
                        <Clock3 className="h-3 w-3" />
                        {routine.schedule_kind}:{routine.schedule_expr}
                    </span>
                    <span>{routine.timezone}</span>
                    <span>{t('tasks.routines.nextRun', { date: fmtDate(routine.next_run_at, locale) })}</span>
                    <span>{t('tasks.routines.lastRun', { date: fmtDate(routine.last_run_at, locale) })}</span>
                </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
                {canFork ? (
                    <IconButton title={t('tasks.routines.action.fork')} onClick={onFork} disabled={forkPending}>
                        <GitFork className="h-4 w-4" />
                    </IconButton>
                ) : null}
                <IconButton title={t('tasks.routines.action.trigger')} onClick={onTrigger} disabled={triggerPending}>
                    <Zap className="h-4 w-4" />
                </IconButton>
                <IconButton
                    title={routine.state === 'enabled' ? t('tasks.routines.action.pause') : t('tasks.routines.action.enable')}
                    onClick={onToggleState}
                    disabled={statePending}
                >
                    {routine.state === 'enabled' ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                </IconButton>
                <IconButton title={t('tasks.routines.action.delete')} onClick={onDelete} disabled={deletePending} danger>
                    <Trash2 className="h-4 w-4" />
                </IconButton>
            </div>
        </article>
    )
}

function IconButton({
    title,
    onClick,
    disabled,
    danger,
    children,
}: {
    title: string
    onClick: () => void
    disabled?: boolean
    danger?: boolean
    children: ReactNode
}) {
    return (
        <button
            type="button"
            title={title}
            aria-label={title}
            onClick={onClick}
            disabled={disabled}
            className={cn(
                'inline-flex h-8 w-8 items-center justify-center rounded-full text-neutral-500 transition-colors hover:bg-neutral-100 hover:text-neutral-950 disabled:pointer-events-none disabled:opacity-50',
                danger && 'text-red-500 hover:bg-red-50 hover:text-red-600',
            )}
        >
            {children}
        </button>
    )
}

function Badge({ className, children }: { className?: string; children: ReactNode }) {
    return (
        <span className={cn('inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold', className)}>
            {children}
        </span>
    )
}
