'use client'

import { Suspense, useMemo, useState, type ReactNode } from 'react'
import { useSearchParams } from 'next/navigation'
import { AlertTriangle, Check, Inbox, RefreshCw, Search, SlidersHorizontal, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { FilterRail, type FilterRailSection } from '@/components/hf/FilterRail'
import { PageHeader } from '@/components/hf/PageHeader'
import { langColor } from '@/lib/lang-color'
import { cn } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'
import { useUnifiedTasks } from '@/lib/tasks/useUnifiedTasks'
import { type NormalizedStatus, type TaskKind, TASK_KINDS } from '@/lib/tasks/types'
import { TaskRow } from '@/components/tasks/task-row'
import { KIND_META } from '@/components/tasks/task-badges'

const STATUS_OPTIONS: (NormalizedStatus | 'all')[] = [
    'all',
    'running',
    'pending',
    'success',
    'failed',
    'stalled',
    'cancelled',
]

interface TaskFilterState {
    kinds: Set<TaskKind>
    status: NormalizedStatus | 'all'
    language: string
    query: string
}

function isTaskKind(value: string | null): value is TaskKind {
    return !!value && (TASK_KINDS as string[]).includes(value)
}

function AllTasksInner() {
    const { t, locale } = useI18n()
    const zh = locale === 'zh'
    const searchParams = useSearchParams()
    const initialKind = searchParams.get('kind')

    const { tasks, counts, isLoading, isFetching, error, refetch, stopTask } = useUnifiedTasks()

    const [filters, setFilters] = useState<TaskFilterState>(() => ({
        kinds: isTaskKind(initialKind) ? new Set<TaskKind>([initialKind]) : new Set<TaskKind>(),
        status: 'all',
        language: 'all',
        query: '',
    }))
    const [filtersOpen, setFiltersOpen] = useState(false)

    const languages = useMemo(() => {
        const set = new Set<string>()
        for (const task of tasks) if (task.language) set.add(task.language)
        return Array.from(set).sort()
    }, [tasks])

    const statusCounts = useMemo(() => {
        const map = new Map<NormalizedStatus, number>()
        for (const task of tasks) map.set(task.status, (map.get(task.status) ?? 0) + 1)
        return map
    }, [tasks])

    const languageCounts = useMemo(() => {
        const map = new Map<string, number>()
        for (const task of tasks) {
            if (!task.language) continue
            map.set(task.language, (map.get(task.language) ?? 0) + 1)
        }
        return map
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

    const hasFilters =
        filters.kinds.size > 0 ||
        filters.status !== 'all' ||
        filters.language !== 'all' ||
        filters.query.trim() !== ''
    const activeFilterCount =
        filters.kinds.size + (filters.status !== 'all' ? 1 : 0) + (filters.language !== 'all' ? 1 : 0)

    const setKind = (kind: TaskKind) => {
        const next = new Set(filters.kinds)
        if (next.has(kind)) next.delete(kind)
        else next.add(kind)
        setFilters({ ...filters, kinds: next })
    }
    const clearFilters = () => setFilters({ kinds: new Set(), status: 'all', language: 'all', query: '' })
    const clearFacets = () => setFilters({ ...filters, kinds: new Set(), status: 'all', language: 'all' })

    const kindLabel = (kind: TaskKind) => {
        const key = KIND_META[kind].labelKey
        const translated = t(key)
        return translated === key ? kind : translated
    }
    const statusLabel = (status: NormalizedStatus | 'all') =>
        status === 'all' ? t('tasks.filter.allStatus') : t(`tasks.status.${status}`)

    const filterSections: FilterRailSection[] = [
        {
            id: 'kind',
            title: zh ? '任务类型' : 'Task kind',
            items: [
                {
                    id: 'all',
                    label: zh ? '全部类型' : 'All kinds',
                    selected: filters.kinds.size === 0,
                    onToggle: () => setFilters({ ...filters, kinds: new Set() }),
                    count: tasks.length,
                    icon: <Check className="h-3.5 w-3.5" />,
                },
                ...TASK_KINDS.map((kind) => ({
                    id: kind,
                    label: kindLabel(kind),
                    selected: filters.kinds.has(kind),
                    onToggle: () => setKind(kind),
                    count: counts.byKind[kind],
                    icon: <span className={cn('h-2.5 w-2.5 rounded-full', KIND_META[kind].dot)} />,
                })),
            ],
        },
        {
            id: 'status',
            title: zh ? '状态' : 'Status',
            items: STATUS_OPTIONS.map((status) => ({
                id: status,
                label: statusLabel(status),
                selected: filters.status === status,
                onToggle: () => setFilters({ ...filters, status }),
                count: status === 'all' ? tasks.length : statusCounts.get(status) ?? 0,
            })),
        },
        ...(languages.length > 0
            ? [
                  {
                      id: 'language',
                      title: zh ? '语言' : 'Language',
                      items: [
                          {
                              id: 'all',
                              label: t('tasks.filter.allLanguages'),
                              selected: filters.language === 'all',
                              onToggle: () => setFilters({ ...filters, language: 'all' }),
                              count: tasks.length,
                              icon: <Check className="h-3.5 w-3.5" />,
                          },
                          ...languages.map((language) => ({
                              id: language,
                              label: language,
                              selected: filters.language === language,
                              onToggle: () => setFilters({ ...filters, language }),
                              count: languageCounts.get(language) ?? 0,
                              color: langColor(language),
                          })),
                      ],
                  },
              ]
            : []),
    ]

    const header = (
        <PageHeader
            title={t('layout.tasksAll')}
            count={`${filtered.length}${filtered.length !== tasks.length ? ` / ${tasks.length}` : ''} ${
                zh ? '个任务' : filtered.length === 1 ? 'task' : 'tasks'
            }`}
            description={t('tasks.all.note')}
            action={
                <Button variant="outline" size="sm" onClick={refetch} isLoading={isFetching} className="gap-1.5 rounded-full px-3.5">
                    <RefreshCw className="h-3.5 w-3.5" />
                    {t('observability.refresh')}
                </Button>
            }
        />
    )

    return (
        <div className="space-y-5">
            {header}

            <div className="lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-6">
                <FilterRail
                    title={zh ? '筛选' : 'Filters'}
                    activeCount={activeFilterCount}
                    sections={filterSections}
                    clearLabel={zh ? '清除' : 'Clear'}
                    onClear={clearFacets}
                    className="sticky top-4 hidden self-start lg:block"
                />

                <main className="min-w-0 space-y-4">
                    <div className="flex flex-wrap items-center gap-2.5">
                        <div className="relative min-w-[180px] flex-1">
                            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
                            <input
                                type="search"
                                value={filters.query}
                                onChange={(event) => setFilters({ ...filters, query: event.target.value })}
                                placeholder={t('tasks.filter.searchPlaceholder')}
                                className="h-9 w-full rounded-full border border-black/[0.08] bg-neutral-50/70 pl-9 pr-4 text-[13px] text-foreground outline-none transition-colors placeholder:text-neutral-400 focus:border-black/20 focus:bg-white focus:ring-2 focus:ring-black/[0.05]"
                            />
                        </div>

                        <button
                            type="button"
                            onClick={() => setFiltersOpen((value) => !value)}
                            className={cn(
                                'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[13px] transition-colors lg:hidden',
                                filtersOpen || activeFilterCount > 0
                                    ? 'border-neutral-900 text-neutral-950'
                                    : 'border-black/[0.08] text-neutral-500 hover:text-neutral-950',
                            )}
                        >
                            <SlidersHorizontal className="h-3.5 w-3.5" />
                            {zh ? '筛选' : 'Filters'}
                            {activeFilterCount > 0 && (
                                <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold text-primary-foreground">
                                    {activeFilterCount}
                                </span>
                            )}
                        </button>
                    </div>

                    {filtersOpen && (
                        <div className="rounded-xl border border-black/[0.08] bg-white p-3 lg:hidden">
                            <FilterRail
                                title={zh ? '筛选' : 'Filters'}
                                activeCount={activeFilterCount}
                                sections={filterSections}
                                clearLabel={zh ? '清除' : 'Clear'}
                                onClear={clearFacets}
                            />
                        </div>
                    )}

                    {hasFilters && (
                        <div className="flex flex-wrap items-center gap-1.5">
                            {Array.from(filters.kinds).map((kind) => (
                                <FilterChip key={kind} onRemove={() => setKind(kind)} removeLabel={zh ? '移除筛选' : 'Remove filter'}>
                                    <span className={cn('h-2 w-2 rounded-full', KIND_META[kind].dot)} />
                                    {kindLabel(kind)}
                                </FilterChip>
                            ))}
                            {filters.status !== 'all' && (
                                <FilterChip
                                    onRemove={() => setFilters({ ...filters, status: 'all' })}
                                    removeLabel={zh ? '移除筛选' : 'Remove filter'}
                                >
                                    {statusLabel(filters.status)}
                                </FilterChip>
                            )}
                            {filters.language !== 'all' && (
                                <FilterChip
                                    onRemove={() => setFilters({ ...filters, language: 'all' })}
                                    removeLabel={zh ? '移除筛选' : 'Remove filter'}
                                >
                                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: langColor(filters.language) }} />
                                    {filters.language}
                                </FilterChip>
                            )}
                            {filters.query.trim() && (
                                <FilterChip
                                    onRemove={() => setFilters({ ...filters, query: '' })}
                                    removeLabel={zh ? '移除搜索' : 'Remove search'}
                                >
                                    {filters.query.trim()}
                                </FilterChip>
                            )}
                            <button
                                type="button"
                                onClick={clearFilters}
                                className="ml-1 text-[12px] text-neutral-500 underline-offset-2 hover:text-neutral-950 hover:underline"
                            >
                                {zh ? '清除全部' : 'Clear all'}
                            </button>
                        </div>
                    )}

                    {isLoading ? (
                        <div className="space-y-3">
                            {Array.from({ length: 4 }).map((_, index) => (
                                <CardSkeleton key={index} className="h-24" />
                            ))}
                        </div>
                    ) : error ? (
                        <EmptyState
                            icon={<AlertTriangle className="h-10 w-10" />}
                            title={t('observability.loadError')}
                            description={error instanceof Error ? error.message : String(error)}
                            action={
                                <Button size="sm" onClick={refetch} isLoading={isFetching} className="gap-1.5 rounded-full px-3.5">
                                    <RefreshCw className="h-3.5 w-3.5" />
                                    {t('observability.refresh')}
                                </Button>
                            }
                        />
                    ) : filtered.length === 0 ? (
                        <EmptyState
                            icon={<Inbox className="h-10 w-10" />}
                            title={t('tasks.all.emptyTitle')}
                            description={t('tasks.all.emptyDesc')}
                        />
                    ) : (
                        <div className="space-y-3">
                            <p className="text-xs text-neutral-500">
                                {t('tasks.all.count', { count: filtered.length, total: tasks.length })}
                            </p>
                            {filtered.map((task) => (
                                <TaskRow key={`${task.kind}-${task.id}`} task={task} onStop={stopTask} showLive />
                            ))}
                        </div>
                    )}
                </main>
            </div>
        </div>
    )
}

export default function AllTasksPage() {
    return (
        <Suspense fallback={<CardSkeleton className="h-64" />}>
            <AllTasksInner />
        </Suspense>
    )
}

function FilterChip({
    children,
    onRemove,
    removeLabel,
}: {
    children: ReactNode
    onRemove: () => void
    removeLabel: string
}) {
    return (
        <span className="inline-flex h-6 items-center gap-1.5 rounded-full border border-black/[0.08] bg-neutral-50 py-0.5 pl-2.5 pr-1 text-[12px] text-neutral-800">
            <span className="inline-flex min-w-0 items-center gap-1.5">{children}</span>
            <button
                type="button"
                onClick={onRemove}
                aria-label={removeLabel}
                className="rounded-full p-0.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-950"
            >
                <X className="h-3 w-3" />
            </button>
        </span>
    )
}
