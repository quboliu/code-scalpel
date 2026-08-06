'use client'

import { Fragment, Suspense, useMemo, useState, type ReactNode } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { AlertTriangle, Check, Inbox, RefreshCw, Search } from 'lucide-react'
import { Virtuoso } from 'react-virtuoso'
import { Button } from '@/components/ui/button'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { FilterRail, type FilterRailSection } from '@/components/hf/FilterRail'
import { langColor } from '@/lib/lang-color'
import { cn } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'
import { taskStopKey, useUnifiedTasks } from '@/lib/tasks/useUnifiedTasks'
import { type NormalizedStatus, type TaskKind, type UnifiedTask } from '@/lib/tasks/types'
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

// P38 #2：filtered 行数超过该阈值时改用 react-virtuoso 虚拟化渲染，
// 阈值与 T6-B（P29 #7）定案一致；行内容两分支保持完全一致。
const VIRTUALIZATION_THRESHOLD = 100

interface TaskFilterState {
    kinds: Set<TaskKind>
    status: NormalizedStatus | 'all'
    language: string
    query: string
}

function AllTasksInner() {
    const { t, locale } = useI18n()
    const zh = locale === 'zh'
    const router = useRouter()
    const pathname = usePathname()
    const searchParams = useSearchParams()
    const taskKindMetas = getVisibleTaskKindMetas()

    const { tasks, counts, isLoading, isFetching, error, refetch, stopTask, stoppingTasks, stopErrors, unavailableSources, staleSources } = useUnifiedTasks()

    // URL 是筛选状态唯一真源：kind/status/language/q 全部由 query 派生；
    // 非法值只回落默认显示，不在 render/effect 中反向清洗 URL。
    const filters = useMemo<TaskFilterState>(() => {
        const kinds = new Set<TaskKind>()
        for (const raw of searchParams.getAll('kind')) {
            for (const part of raw.split(',')) {
                const kind = part.trim()
                if (isVisibleTaskKind(kind)) kinds.add(kind)
            }
        }
        const statusRaw = searchParams.get('status')
        const status =
            statusRaw && (STATUS_OPTIONS as string[]).includes(statusRaw)
                ? (statusRaw as NormalizedStatus | 'all')
                : 'all'
        const languageRaw = searchParams.get('language')
        const language = languageRaw && languageRaw !== 'all' ? languageRaw : 'all'
        return { kinds, status, language, query: searchParams.get('q') ?? '' }
    }, [searchParams])
    const [filtersOpen, setFiltersOpen] = useState(false)

    // 所有筛选操作只改 URL：默认值出 URL，无关 query 参数原样保留；
    // next query 与当前完全一致时跳过 replace，避免循环/无效导航。
    const applyFilters = (update: (current: TaskFilterState) => TaskFilterState) => {
        const next = update(filters)
        const params = new URLSearchParams(searchParams.toString())
        if (next.kinds.size > 0) params.set('kind', Array.from(next.kinds).sort().join(','))
        else params.delete('kind')
        if (next.status !== 'all') params.set('status', next.status)
        else params.delete('status')
        if (next.language !== 'all') params.set('language', next.language)
        else params.delete('language')
        if (next.query.trim()) params.set('q', next.query)
        else params.delete('q')
        const query = params.toString()
        if (query === searchParams.toString()) return
        router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false })
    }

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

    const setKind = (kind: TaskKind) =>
        applyFilters((current) => {
            const kinds = new Set(current.kinds)
            if (kinds.has(kind)) kinds.delete(kind)
            else kinds.add(kind)
            return { ...current, kinds }
        })
    const clearFilters = () =>
        applyFilters(() => ({ kinds: new Set(), status: 'all', language: 'all', query: '' }))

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
                    onToggle: () => applyFilters((current) => ({ ...current, kinds: new Set() })),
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
                onToggle: () => applyFilters((current) => ({ ...current, status })),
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
                              onToggle: () => applyFilters((current) => ({ ...current, language: 'all' })),
                              count: tasks.length,
                              icon: <Check className="h-3.5 w-3.5" />,
                          },
                          ...languages.map((language) => ({
                              id: language,
                              label: language,
                              selected: filters.language === language,
                              onToggle: () => applyFilters((current) => ({ ...current, language })),
                              count: languageCounts.get(language) ?? 0,
                              color: langColor(language),
                          })),
                      ],
                  },
              ]
            : []),
    ]

    // 行渲染两分支（普通 map / virtuoso itemContent）共用，保证内容与停止接线完全一致。
    const renderTaskRow = (task: UnifiedTask) => (
        <TaskRow
            task={task}
            onStop={stopTask}
            stopping={stoppingTasks.has(taskStopKey(task))}
            stopError={stopErrors[taskStopKey(task)]}
            showLive
        />
    )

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
                                onChange={(event) => applyFilters((current) => ({ ...current, query: event.target.value }))}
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
                                    onRemove={() => applyFilters((current) => ({ ...current, status: 'all' }))}
                                    removeLabel={zh ? '移除筛选' : 'Remove filter'}
                                >
                                    <span className="text-gray-400">{zh ? '状态' : 'Status'}:</span>
                                    {statusLabel(filters.status)}
                                </FilterChip>
                            )}
                            {filters.language !== 'all' && (
                                <FilterChip
                                    onRemove={() => applyFilters((current) => ({ ...current, language: 'all' }))}
                                    removeLabel={zh ? '移除筛选' : 'Remove filter'}
                                >
                                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: langColor(filters.language) }} />
                                    {filters.language}
                                </FilterChip>
                            )}
                            {filters.query.trim() && (
                                <FilterChip
                                    onRemove={() => applyFilters((current) => ({ ...current, query: '' }))}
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
                            {filtered.length <= VIRTUALIZATION_THRESHOLD ? (
                                <div className="space-y-3">
                                    {filtered.map((task) => (
                                        <Fragment key={`${task.kind}-${task.id}`}>{renderTaskRow(task)}</Fragment>
                                    ))}
                                </div>
                            ) : (
                                <Virtuoso
                                    useWindowScroll
                                    data={filtered}
                                    computeItemKey={(_index, task) => `${task.kind}-${task.id}`}
                                    itemContent={(_index, task) => <div className="pb-3">{renderTaskRow(task)}</div>}
                                />
                            )}
                            {/* P38 #5：合流来源口径透明——客户端显式 limit 的来源如实标注。 */}
                            <p className="text-xs text-neutral-500">{t('tasks.all.sourcesNote')}</p>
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
