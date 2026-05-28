'use client'

import { Suspense, useMemo, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { Inbox, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useI18n } from '@/lib/i18n'
import { useUnifiedTasks } from '@/lib/tasks/useUnifiedTasks'
import { type TaskKind, TASK_KINDS } from '@/lib/tasks/types'
import { TaskRow } from '@/components/tasks/task-row'
import { TaskFilters, type TaskFilterState } from '@/components/tasks/task-filters'

function isTaskKind(value: string | null): value is TaskKind {
    return !!value && (TASK_KINDS as string[]).includes(value)
}

function AllTasksInner() {
    const { t } = useI18n()
    const searchParams = useSearchParams()
    const initialKind = searchParams.get('kind')

    const { tasks, counts, isLoading, isFetching, error, refetch, stopTask } = useUnifiedTasks()

    const [filters, setFilters] = useState<TaskFilterState>(() => ({
        kinds: isTaskKind(initialKind) ? new Set<TaskKind>([initialKind]) : new Set<TaskKind>(),
        status: 'all',
        language: 'all',
        query: '',
    }))

    const languages = useMemo(() => {
        const set = new Set<string>()
        for (const task of tasks) if (task.language) set.add(task.language)
        return Array.from(set).sort()
    }, [tasks])

    const filtered = useMemo(() => {
        const q = filters.query.trim().toLowerCase()
        return tasks.filter((task) => {
            if (filters.kinds.size > 0 && !filters.kinds.has(task.kind)) return false
            if (filters.status !== 'all' && task.status !== filters.status) return false
            if (filters.language !== 'all' && task.language !== filters.language) return false
            if (q) {
                const hay = `${task.projectName ?? ''} ${task.projectId ?? ''} ${task.id}`.toLowerCase()
                if (!hay.includes(q)) return false
            }
            return true
        })
    }, [tasks, filters])

    return (
        <div className="space-y-5">
            <div className="flex items-center justify-between gap-3">
                <p className="text-xs text-muted-foreground">{t('tasks.all.note')}</p>
                <Button variant="outline" size="sm" onClick={refetch} isLoading={isFetching} className="shrink-0 gap-1.5">
                    <RefreshCw className="h-3.5 w-3.5" />
                    {t('observability.refresh')}
                </Button>
            </div>

            <TaskFilters state={filters} onChange={setFilters} languages={languages} counts={counts.byKind} />

            {isLoading ? (
                <div className="space-y-3">
                    {Array.from({ length: 4 }).map((_, i) => (
                        <Skeleton key={i} className="h-20" />
                    ))}
                </div>
            ) : error ? (
                <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-6 text-sm font-medium text-destructive">
                    {t('observability.loadError')}
                </div>
            ) : filtered.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border py-16 text-center">
                    <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
                        <Inbox className="h-6 w-6" />
                    </div>
                    <h3 className="text-sm font-semibold text-foreground">{t('tasks.all.emptyTitle')}</h3>
                    <p className="mt-1 text-xs text-muted-foreground">{t('tasks.all.emptyDesc')}</p>
                </div>
            ) : (
                <>
                    <p className="text-xs text-muted-foreground">
                        {t('tasks.all.count', { count: filtered.length, total: tasks.length })}
                    </p>
                    <div className="space-y-3">
                        {filtered.map((task) => (
                            <TaskRow key={`${task.kind}-${task.id}`} task={task} onStop={stopTask} showLive />
                        ))}
                    </div>
                </>
            )}
        </div>
    )
}

export default function AllTasksPage() {
    return (
        <Suspense fallback={<Skeleton className="h-64" />}>
            <AllTasksInner />
        </Suspense>
    )
}
