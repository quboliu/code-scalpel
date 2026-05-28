'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Activity, AlertTriangle, ArrowUpRight, CheckCircle2, Loader2, RefreshCw, XCircle } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { cn, formatDate } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'
import { useUnifiedTasks } from '@/lib/tasks/useUnifiedTasks'
import { type TaskKind, TASK_KINDS } from '@/lib/tasks/types'
import { TaskRow } from '@/components/tasks/task-row'
import { TaskStat } from '@/components/tasks/task-stat'
import { KIND_META } from '@/components/tasks/task-badges'

export default function TasksOverviewPage() {
    const { t, locale } = useI18n()
    const { running, tasks, counts, isLoading, isFetching, error, generatedAt, refetch, stopTask } =
        useUnifiedTasks({ liveInterval: 3000 })

    const [kindFilter, setKindFilter] = useState<Set<TaskKind>>(new Set())

    const filteredRunning = useMemo(
        () => (kindFilter.size === 0 ? running : running.filter((task) => kindFilter.has(task.kind))),
        [running, kindFilter]
    )

    const stalled = useMemo(() => tasks.filter((task) => task.status === 'stalled'), [tasks])

    const toggleKind = (kind: TaskKind) => {
        setKindFilter((prev) => {
            const next = new Set(prev)
            if (next.has(kind)) next.delete(kind)
            else next.add(kind)
            return next
        })
    }

    if (isLoading) {
        return (
            <div className="space-y-6">
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    {Array.from({ length: 4 }).map((_, i) => (
                        <Skeleton key={i} className="h-24" />
                    ))}
                </div>
                <Skeleton className="h-64" />
            </div>
        )
    }

    if (error) {
        return (
            <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-6 text-sm font-medium text-destructive">
                {t('observability.loadError')}
            </div>
        )
    }

    return (
        <div className="space-y-6">
            {/* KPI 条 */}
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <TaskStat
                    label={t('tasks.kpi.running')}
                    value={counts.running}
                    icon={Activity}
                    iconTone="text-cyan-500"
                    tone={counts.running > 0 ? 'text-cyan-600 dark:text-cyan-400' : 'text-foreground'}
                    accent={counts.running > 0}
                />
                <TaskStat
                    label={t('tasks.kpi.stalled')}
                    value={counts.stalled}
                    icon={AlertTriangle}
                    iconTone="text-orange-500"
                    tone={counts.stalled > 0 ? 'text-orange-600 dark:text-orange-400' : 'text-foreground'}
                />
                <TaskStat
                    label={t('tasks.kpi.failed')}
                    value={counts.failed}
                    icon={XCircle}
                    iconTone="text-red-500"
                    tone={counts.failed > 0 ? 'text-red-600 dark:text-red-400' : 'text-foreground'}
                />
                <TaskStat label={t('tasks.kpi.total')} value={counts.total} icon={CheckCircle2} />
            </div>

            {/* 进行中实时聚合 */}
            <Card>
                <CardHeader className="pb-3">
                    <div className="flex items-center justify-between gap-3">
                        <CardTitle className="flex items-center gap-2 text-base">
                            <Loader2 className={cn('h-4 w-4 text-cyan-500', counts.running > 0 && 'animate-spin')} />
                            {t('tasks.running.title')}
                            <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
                                {filteredRunning.length}
                            </span>
                        </CardTitle>
                        <div className="flex items-center gap-3 text-xs text-muted-foreground">
                            {generatedAt && (
                                <span className="hidden sm:inline">
                                    {t('observability.lastUpdated', { date: formatDate(generatedAt, locale) })}
                                </span>
                            )}
                            <Button variant="outline" size="sm" onClick={refetch} isLoading={isFetching} className="gap-1.5">
                                <RefreshCw className="h-3.5 w-3.5" />
                                {t('observability.refresh')}
                            </Button>
                        </div>
                    </div>
                    {/* kind 过滤 chip */}
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                        {TASK_KINDS.map((kind) => {
                            const meta = KIND_META[kind]
                            const active = kindFilter.has(kind)
                            const c = counts.runningByKind[kind]
                            return (
                                <button
                                    key={kind}
                                    type="button"
                                    onClick={() => toggleKind(kind)}
                                    className={cn(
                                        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition',
                                        active ? 'border-transparent ' + meta.tone : 'border-border text-muted-foreground hover:bg-muted',
                                        c === 0 && !active && 'opacity-50'
                                    )}
                                >
                                    <span className={cn('h-1.5 w-1.5 rounded-full', active ? meta.dot : 'bg-muted-foreground/40')} />
                                    {t(meta.labelKey)}
                                    <span className="tabular-nums opacity-70">{c}</span>
                                </button>
                            )
                        })}
                    </div>
                </CardHeader>
                <CardContent>
                    {filteredRunning.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-12 text-center">
                            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-500 dark:bg-emerald-500/10">
                                <CheckCircle2 className="h-6 w-6" />
                            </div>
                            <h3 className="text-sm font-semibold text-foreground">{t('tasks.running.emptyTitle')}</h3>
                            <p className="mt-1 text-xs text-muted-foreground">{t('tasks.running.emptyDesc')}</p>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {filteredRunning.map((task) => (
                                <TaskRow key={`${task.kind}-${task.id}`} task={task} onStop={stopTask} showLive />
                            ))}
                        </div>
                    )}
                </CardContent>
            </Card>

            {/* 各类型摘要卡 */}
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {TASK_KINDS.filter((k) => k !== 'qa').map((kind) => {
                    const meta = KIND_META[kind]
                    const Icon = meta.icon
                    return (
                        <Link key={kind} href={`/tasks/all?kind=${kind}`}>
                            <Card className="h-full transition hover:border-primary/30 hover:shadow-sm">
                                <CardContent className="p-4">
                                    <div className="flex items-center justify-between">
                                        <span className={cn('inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium', meta.tone)}>
                                            <Icon className="h-3.5 w-3.5" />
                                            {t(meta.labelKey)}
                                        </span>
                                        <ArrowUpRight className="h-4 w-4 text-muted-foreground" />
                                    </div>
                                    <div className="mt-3 flex items-end gap-3">
                                        <div>
                                            <p className="text-2xl font-bold tabular-nums text-foreground">{counts.byKind[kind]}</p>
                                            <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{t('tasks.summary.recent')}</p>
                                        </div>
                                        {counts.runningByKind[kind] > 0 && (
                                            <div className="mb-1">
                                                <span className="rounded-full bg-cyan-100 px-2 py-0.5 text-xs font-semibold text-cyan-700 dark:bg-cyan-500/15 dark:text-cyan-300">
                                                    {counts.runningByKind[kind]} {t('tasks.summary.running')}
                                                </span>
                                            </div>
                                        )}
                                    </div>
                                </CardContent>
                            </Card>
                        </Link>
                    )
                })}
            </div>

            {/* 卡住预警 */}
            {stalled.length > 0 && (
                <Card className="border-orange-200 dark:border-orange-500/30">
                    <CardHeader className="pb-3">
                        <CardTitle className="flex items-center gap-2 text-base">
                            <AlertTriangle className="h-4 w-4 text-orange-500" />
                            {t('tasks.stalled.title')}
                            <span className="rounded-full bg-orange-100 px-2 py-0.5 text-xs font-medium text-orange-700 tabular-nums dark:bg-orange-500/15 dark:text-orange-300">
                                {stalled.length}
                            </span>
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        {stalled.map((task) => (
                            <TaskRow key={`${task.kind}-${task.id}`} task={task} onStop={stopTask} />
                        ))}
                    </CardContent>
                </Card>
            )}
        </div>
    )
}
