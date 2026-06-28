'use client'

import { useMemo, useState, type ReactNode } from 'react'
import Link from 'next/link'
import {
    Activity,
    AlertTriangle,
    ArrowUpRight,
    CheckCircle2,
    Loader2,
    RefreshCw,
    XCircle,
    type LucideIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn, formatDate } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'
import { useUnifiedTasks } from '@/lib/tasks/useUnifiedTasks'
import { type TaskKind } from '@/lib/tasks/types'
import {
    getTaskKindCardMetas,
    getTaskKindMeta,
    getVisibleTaskKindMetas,
    taskKindDescription,
    taskKindLabel,
} from '@/lib/tasks/task-kind-registry'
import { TaskRow } from '@/components/tasks/task-row'
import { AssetCard } from '@/components/hf/AssetCard'
import { AssetGrid } from '@/components/hf/AssetGrid'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { FilterRail, type FilterRailSection } from '@/components/hf/FilterRail'

export default function TasksOverviewPage() {
    const { t, locale } = useI18n()
    const zh = locale === 'zh'
    const { running, tasks, counts, isLoading, isFetching, error, generatedAt, refetch, stopTask } =
        useUnifiedTasks({ liveInterval: 3000 })
    const taskKindMetas = getVisibleTaskKindMetas()
    const taskKindCardMetas = getTaskKindCardMetas()

    const [kindFilter, setKindFilter] = useState<Set<TaskKind>>(new Set())
    const [filtersOpen, setFiltersOpen] = useState(false)

    const filteredRunning = useMemo(
        () => (kindFilter.size === 0 ? running : running.filter((task) => kindFilter.has(task.kind))),
        [running, kindFilter],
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

    const clearKindFilters = () => setKindFilter(new Set())
    const activeFilterCount = kindFilter.size

    const filterSections: FilterRailSection[] = [
        {
            id: 'kind',
            title: zh ? '任务类型' : 'Task kind',
            items: [
                {
                    id: 'all',
                    label: zh ? '全部运行中' : 'All running',
                    selected: kindFilter.size === 0,
                    onToggle: clearKindFilters,
                    count: running.length,
                    icon: <span className="h-2.5 w-2.5 rounded-full bg-neutral-300" />,
                },
                ...taskKindMetas.map((meta) => ({
                    id: meta.kind,
                    label: taskKindLabel(meta.kind, t),
                    selected: kindFilter.has(meta.kind),
                    onToggle: () => toggleKind(meta.kind),
                    count: counts.runningByKind[meta.kind],
                    icon: <span className={cn('h-2.5 w-2.5 rounded-full', meta.dotClassName)} />,
                })),
            ],
        },
    ]

    const pageHeader = (
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
                <div className="flex items-baseline gap-2 text-lg">
                    <h1 className="font-semibold">{t('layout.tasksOverview')}</h1>
                    <span className="text-sm font-normal text-gray-400">
                        {counts.total} {zh ? '个任务' : counts.total === 1 ? 'task' : 'tasks'}
                    </span>
                </div>
                <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{t('tasks.subtitle')}</p>
            </div>
            <Button variant="outline" size="sm" onClick={() => refetch()} isLoading={isFetching} className="gap-1.5 rounded-full px-3.5">
                <RefreshCw className="h-3.5 w-3.5" />
                {t('observability.refresh')}
            </Button>
        </div>
    )

    if (isLoading) {
        return (
            <div>
                {pageHeader}
                <AssetGrid className="sm:grid-cols-2 xl:grid-cols-4">
                    {Array.from({ length: 4 }).map((_, index) => (
                        <CardSkeleton key={index} />
                    ))}
                </AssetGrid>
                <div className="mt-5 lg:grid lg:grid-cols-12 lg:items-start lg:gap-6">
                    <div className="hidden space-y-2 lg:col-span-3 lg:block">
                        {Array.from({ length: 6 }).map((_, index) => (
                            <div key={index} className="h-7 animate-pulse rounded-md bg-neutral-100" />
                        ))}
                    </div>
                    <CardSkeleton className="h-64 lg:col-span-9" />
                </div>
            </div>
        )
    }

    if (error) {
        return (
            <div>
                {pageHeader}
                <EmptyState
                    icon={<AlertTriangle className="h-10 w-10" />}
                    title={t('observability.loadError')}
                    description={error instanceof Error ? error.message : String(error)}
                    action={
                        <Button size="sm" onClick={() => refetch()} isLoading={isFetching} className="gap-1.5 rounded-full px-3.5">
                            <RefreshCw className="h-3.5 w-3.5" />
                            {t('observability.refresh')}
                        </Button>
                    }
                />
            </div>
        )
    }

    return (
        <div>
            {pageHeader}

            <AssetGrid className="sm:grid-cols-2 xl:grid-cols-4">
                <MetricCard
                    label={t('tasks.kpi.running')}
                    value={counts.running}
                    icon={Activity}
                    iconClassName="border-cyan-100 bg-cyan-50 text-cyan-700"
                    updatedLabel={zh ? '实时' : 'Live'}
                    tone={counts.running > 0 ? 'text-cyan-700' : 'text-neutral-950'}
                    zh={zh}
                />
                <MetricCard
                    label={t('tasks.kpi.stalled')}
                    value={counts.stalled}
                    icon={AlertTriangle}
                    iconClassName="border-rose-100 bg-rose-50 text-rose-700"
                    updatedLabel={zh ? '观察' : 'Watch'}
                    tone={counts.stalled > 0 ? 'text-rose-700' : 'text-neutral-950'}
                    zh={zh}
                />
                <MetricCard
                    label={t('tasks.kpi.failed')}
                    value={counts.failed}
                    icon={XCircle}
                    iconClassName="border-red-100 bg-red-50 text-red-700"
                    updatedLabel={zh ? '错误' : 'Failed'}
                    tone={counts.failed > 0 ? 'text-red-700' : 'text-neutral-950'}
                    zh={zh}
                />
                <MetricCard
                    label={t('tasks.kpi.total')}
                    value={counts.total}
                    icon={CheckCircle2}
                    iconClassName="border-emerald-100 bg-emerald-50 text-emerald-700"
                    updatedLabel={zh ? '总览' : 'Total'}
                    zh={zh}
                />
            </AssetGrid>

            <div className="mt-5 lg:grid lg:grid-cols-12 lg:items-start lg:gap-6">
                <FilterRail
                    title={zh ? '筛选' : 'Filters'}
                    activeCount={activeFilterCount}
                    sections={filterSections}
                    clearLabel={zh ? '清除' : 'Clear'}
                    onClear={clearKindFilters}
                    className="no-scrollbar hidden lg:col-span-3 lg:block lg:sticky lg:top-6 lg:max-h-[calc(100vh-7rem)] lg:self-start lg:overflow-y-auto lg:overflow-x-hidden lg:overscroll-contain"
                />

                <main className="min-w-0 space-y-5 lg:col-span-9">
                    <section className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <SectionTitle
                                icon={<Loader2 className={cn('h-4 w-4 text-cyan-600', counts.running > 0 && 'animate-spin')} />}
                                title={t('tasks.running.title')}
                                count={filteredRunning.length}
                            />
                            <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500">
                                {generatedAt && (
                                    <span className="hidden sm:inline">
                                        {t('observability.lastUpdated', { date: formatDate(generatedAt, locale) })}
                                    </span>
                                )}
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
                        </div>

                        {filtersOpen && (
                            <div className="rounded-xl border border-gray-100 px-3 lg:hidden dark:border-gray-800">
                                <FilterRail
                                    title={zh ? '筛选' : 'Filters'}
                                    activeCount={activeFilterCount}
                                    sections={filterSections}
                                    clearLabel={zh ? '清除' : 'Clear'}
                                    onClear={clearKindFilters}
                                />
                            </div>
                        )}

                        {activeFilterCount > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5">
                                {Array.from(kindFilter).map((kind) => (
                                    <FilterChip key={kind} onRemove={() => toggleKind(kind)} removeLabel={zh ? '移除筛选' : 'Remove filter'}>
                                        <span className={cn('h-2 w-2 rounded-full', getTaskKindMeta(kind).dotClassName)} />
                                        {taskKindLabel(kind, t)}
                                    </FilterChip>
                                ))}
                                <button
                                    type="button"
                                    onClick={clearKindFilters}
                                    className="px-1 text-xs text-blue-600 hover:underline dark:text-blue-400"
                                >
                                    {zh ? '清除全部' : 'Clear all'}
                                </button>
                            </div>
                        )}

                        {filteredRunning.length === 0 ? (
                            <EmptyState
                                icon={<CheckCircle2 className="h-10 w-10" />}
                                title={t('tasks.running.emptyTitle')}
                                description={t('tasks.running.emptyDesc')}
                            />
                        ) : (
                            <div className="space-y-3">
                                {filteredRunning.map((task) => (
                                    <TaskRow key={`${task.kind}-${task.id}`} task={task} onStop={stopTask} showLive />
                                ))}
                            </div>
                        )}
                    </section>

                    <section className="space-y-3">
                        <SectionTitle title={zh ? '任务类型' : 'Task types'} count={taskKindCardMetas.length} />
                        <AssetGrid className="sm:grid-cols-2 xl:grid-cols-4">
                            {taskKindCardMetas.map((meta) => {
                                const kind = meta.kind
                                const Icon = meta.icon
                                const runningCount = counts.runningByKind[kind]
                                const label = taskKindLabel(kind, t)
                                return (
                                    <AssetCard
                                        key={kind}
                                        href={`/tasks/all?kind=${kind}`}
                                        title={label}
                                        titleText={label}
                                        description={taskKindDescription(kind, t)}
                                        typeLabel={zh ? '任务类型' : 'Task kind'}
                                        typeIcon={<Icon className="h-3.5 w-3.5" />}
                                        typeIconClassName={meta.cardIconClassName}
                                        updatedLabel={`${counts.byKind[kind]} ${zh ? '最近' : 'recent'}`}
                                        tags={[
                                            { key: 'total', label: `${counts.byKind[kind]} ${t('tasks.summary.recent')}`, variant: 'neutral' },
                                            ...(runningCount > 0
                                                ? [
                                                      {
                                                          key: 'running',
                                                          label: `${runningCount} ${t('tasks.summary.running')}`,
                                                          variant: 'category' as const,
                                                          value: kind,
                                                      },
                                                  ]
                                                : []),
                                        ]}
                                        footerItems={[
                                            {
                                                key: 'open',
                                                icon: <ArrowUpRight className="h-3 w-3" />,
                                                label: zh ? '打开明细' : 'Open details',
                                            },
                                        ]}
                                        ariaLabel={label}
                                    />
                                )
                            })}
                        </AssetGrid>
                    </section>

                    {stalled.length > 0 && (
                        <section className="space-y-3">
                            <SectionTitle
                                icon={<AlertTriangle className="h-4 w-4 text-rose-600" />}
                                title={t('tasks.stalled.title')}
                                count={stalled.length}
                            />
                            <div className="space-y-3">
                                {stalled.map((task) => (
                                    <TaskRow key={`${task.kind}-${task.id}`} task={task} onStop={stopTask} />
                                ))}
                            </div>
                        </section>
                    )}
                </main>
            </div>
        </div>
    )
}

function MetricCard({
    label,
    value,
    icon: Icon,
    iconClassName,
    updatedLabel,
    tone = 'text-neutral-950',
    zh,
}: {
    label: string
    value: string | number
    icon: LucideIcon
    iconClassName: string
    updatedLabel: string
    tone?: string
    zh: boolean
}) {
    return (
        <AssetCard
            title={<span className={cn('text-2xl font-bold tabular-nums', tone)}>{value}</span>}
            titleText={String(value)}
            description={label}
            typeLabel={zh ? '指标' : 'Metric'}
            typeIcon={<Icon className="h-3.5 w-3.5" />}
            typeIconClassName={iconClassName}
            updatedLabel={updatedLabel}
            tags={[{ key: 'label', label, variant: 'neutral' }]}
        />
    )
}

function SectionTitle({ icon, title, count }: { icon?: ReactNode; title: ReactNode; count?: number }) {
    return (
        <div className="flex items-center gap-2">
            {icon}
            <h2 className="text-sm font-semibold text-neutral-900">{title}</h2>
            {count !== undefined && (
                <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] text-neutral-500">{count}</span>
            )}
        </div>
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
