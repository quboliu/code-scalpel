'use client'

import { Suspense, useMemo, useState, type ReactNode } from 'react'
import { useSearchParams } from 'next/navigation'
import { AlertTriangle, Check, Inbox, RefreshCw, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { FilterRail, type FilterRailSection } from '@/components/hf/FilterRail'
import { langColor } from '@/lib/lang-color'
import { cn } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'
import { useUnifiedTasks } from '@/lib/tasks/useUnifiedTasks'
import { type NormalizedStatus, type TaskKind } from '@/lib/tasks/types'
import {
    getTaskKindMeta,
    getVisibleTaskKindMetas,
    isVisibleTaskKind,
    taskKindLabel,
} from '@/lib/tasks/task-kind-registry'
import { TaskRow } from '@/components/tasks/task-row'
import { UnifiedTaskSourceHealth } from '@/components/tasks/unified-task-source-health'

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

function AllTasksInner() {
    const { t, locale } = useI18n()
    const zh = locale === 'zh'
    const searchParams = useSearchParams()
    const initialKind = searchParams.get('kind')
    const taskKindMetas = getVisibleTaskKindMetas()

    const { tasks, counts, isLoading, isFetching, error, refetch, stopTask, unavailableSources, staleSources } = useUnifiedTasks()

    const [filters, setFilters] = useState<TaskFilterState>(() => ({
        kinds: isVisibleTaskKind(initialKind) ? new Set<TaskKind>([initialKind]) : new Set<TaskKind>(),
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
        filters.kinds.size + (filters.status !== 'all' ? 1 : 0) + (filters.language !== 'all' ? 1 : 0) + (filters.query.trim() ? 1 : 0)

    const setKind = (kind: TaskKind) => {
        const next = new Set(filters.kinds)
        if (next.has(kind)) next.delete(kind)
        else next.add(kind)
        setFilters({ ...filters, kinds: next })
    }
    const clearFilters = () => setFilters({ kinds: new Set(), status: 'all', language: 'all', query: '' })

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
                ...taskKindMetas.map((meta) => ({
                    id: meta.kind,
                    label: taskKindLabel(meta.kind, t),
                    selected: filters.kinds.has(meta.kind),
                    onToggle: () => setKind(meta.kind),
                    count: counts.byKind[meta.kind],
                    icon: <span className={cn('h-2.5 w-2.5 rounded-full', meta.dotClassName)} />,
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
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
                <div className="flex items-baseline gap-2 text-lg">
                    <h1 className="font-semibold">{t('layout.tasksAll')}</h1>
                    <span className="text-sm font-normal text-gray-400">
                        {filtered.length}
                        {filtered.length !== tasks.length && <span className="text-gray-300"> / {tasks.length}</span>}
                    </span>
                </div>
                <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{t('tasks.all.note')}</p>
            </div>
            <Button variant="outline" size="sm" onClick={refetch} isLoading={isFetching} className="gap-1.5 rounded-full px-3.5">
                <RefreshCw className="h-3.5 w-3.5" />
                {t('observability.refresh')}
            </Button>
        </div>
    )

    return (
        <div>
            {header}

            <UnifiedTaskSourceHealth
                unavailableSources={unavailableSources}
                staleSources={staleSources}
                className="mb-5"
            />

            <div className="lg:grid lg:grid-cols-12 lg:items-start lg:gap-6">
                <FilterRail
                    title={zh ? '筛选' : 'Filters'}
                    activeCount={activeFilterCount}
                    sections={filterSections}
                    clearLabel={zh ? '清除' : 'Clear'}
                    onClear={clearFilters}
                    className="no-scrollbar hidden lg:col-span-3 lg:block lg:sticky lg:top-6 lg:max-h-[calc(100vh-7rem)] lg:self-start lg:overflow-y-auto lg:overflow-x-hidden lg:overscroll-contain"
                />

                <main className="min-w-0 space-y-4 lg:col-span-9">
                    <div className="flex flex-wrap items-center gap-3">
                        <div className="relative min-w-0 flex-1 sm:max-w-xs">
                            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                            <input
                                type="search"
                                value={filters.query}
                                onChange={(event) => setFilters({ ...filters, query: event.target.value })}
                                placeholder={t('tasks.filter.searchPlaceholder')}
                                className="h-9 w-full rounded-full border border-gray-200 bg-white pl-8 pr-3 text-sm shadow-inner outline-none placeholder:text-gray-400 focus:shadow-xl dark:border-gray-700 dark:bg-gray-950"
                            />
                        </div>

                        <button
                            type="button"
                            onClick={() => setFiltersOpen((value) => !value)}
                            className={cn(
                                'btn rounded-full lg:hidden',
                                filtersOpen || activeFilterCount > 0
                                    ? 'border-gray-900 text-gray-950 dark:border-gray-100 dark:text-gray-100'
                                    : '',
                            )}
                        >
                            {zh ? '筛选' : 'Filters'}
                            {activeFilterCount > 0 && (
                                <span className="rounded-full bg-black px-1.5 text-xs text-white dark:bg-white dark:text-black">
                                    {activeFilterCount}
                                </span>
                            )}
                        </button>
                    </div>

                    {filtersOpen && (
                        <div className="rounded-xl border border-gray-100 px-3 lg:hidden dark:border-gray-800">
                            <FilterRail
                                title={zh ? '筛选' : 'Filters'}
                                activeCount={activeFilterCount}
                                sections={filterSections}
                                clearLabel={zh ? '清除' : 'Clear'}
                                onClear={clearFilters}
                            />
                        </div>
                    )}

                    {hasFilters && (
                        <div className="flex flex-wrap items-center gap-1.5">
                            {Array.from(filters.kinds).map((kind) => (
                                <FilterChip key={kind} onRemove={() => setKind(kind)} removeLabel={zh ? '移除筛选' : 'Remove filter'}>
                                    <span className={cn('h-2 w-2 rounded-full', getTaskKindMeta(kind).dotClassName)} />
                                    {taskKindLabel(kind, t)}
                                </FilterChip>
                            ))}
                            {filters.status !== 'all' && (
                                <FilterChip
                                    onRemove={() => setFilters({ ...filters, status: 'all' })}
                                    removeLabel={zh ? '移除筛选' : 'Remove filter'}
                                >
                                    <span className="text-gray-400">{zh ? '状态' : 'Status'}:</span>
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
                                    <span className="text-gray-400">{zh ? '搜索' : 'Query'}:</span>
                                    {filters.query.trim()}
                                </FilterChip>
                            )}
                            <button
                                type="button"
                                onClick={clearFilters}
                                className="px-1 text-xs text-blue-600 hover:underline dark:text-blue-400"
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
        <button
            type="button"
            onClick={onRemove}
            aria-label={removeLabel}
            className="inline-flex items-center gap-1 rounded-full border border-gray-200 bg-white px-2 py-0.5 text-xs text-gray-700 hover:border-gray-300 dark:border-gray-700 dark:bg-gray-950 dark:text-gray-300"
        >
            {children}
            <svg width="9" height="9" viewBox="0 0 10 10" className="text-gray-400" aria-hidden="true">
                <path d="M1 1l8 8M9 1l-8 8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
        </button>
    )
}
