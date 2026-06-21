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
    SlidersHorizontal,
    X,
    XCircle,
    type LucideIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn, formatDate } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'
import { useUnifiedTasks } from '@/lib/tasks/useUnifiedTasks'
import { type TaskKind, TASK_KINDS } from '@/lib/tasks/types'
import { TaskRow } from '@/components/tasks/task-row'
import { KIND_META } from '@/components/tasks/task-badges'
import { AssetCard } from '@/components/hf/AssetCard'
import { AssetGrid } from '@/components/hf/AssetGrid'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { FilterRail, type FilterRailSection } from '@/components/hf/FilterRail'
import { PageHeader } from '@/components/hf/PageHeader'

export default function TasksOverviewPage() {
    const { t, locale } = useI18n()
    const zh = locale === 'zh'
    const { running, tasks, counts, isLoading, isFetching, error, generatedAt, refetch, stopTask } =
        useUnifiedTasks({ liveInterval: 3000 })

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
                ...TASK_KINDS.map((kind) => ({
                    id: kind,
                    label: kindLabel(kind, t, zh),
                    selected: kindFilter.has(kind),
                    onToggle: () => toggleKind(kind),
                    count: counts.runningByKind[kind],
                    icon: <span className={cn('h-2.5 w-2.5 rounded-full', kindDotClass(kind))} />,
                })),
            ],
        },
    ]

    const pageHeader = (
        <PageHeader
            title={t('layout.tasksOverview')}
            count={`${counts.total} ${zh ? '个任务' : counts.total === 1 ? 'task' : 'tasks'}`}
            description={t('tasks.subtitle')}
            action={
                <Button variant="outline" size="sm" onClick={() => refetch()} isLoading={isFetching} className="gap-1.5 rounded-full px-3.5">
                    <RefreshCw className="h-3.5 w-3.5" />
                    {t('observability.refresh')}
                </Button>
            }
        />
    )

    if (isLoading) {
        return (
            <div className="space-y-5">
                {pageHeader}
                <AssetGrid className="sm:grid-cols-2 xl:grid-cols-4">
                    {Array.from({ length: 4 }).map((_, index) => (
                        <CardSkeleton key={index} />
                    ))}
                </AssetGrid>
                <div className="lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-6">
                    <div className="hidden space-y-2 lg:block">
                        {Array.from({ length: 6 }).map((_, index) => (
                            <div key={index} className="h-7 animate-pulse rounded-md bg-neutral-100" />
                        ))}
                    </div>
                    <CardSkeleton className="h-64" />
                </div>
            </div>
        )
    }

    if (error) {
        return (
            <div className="space-y-5">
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
        <div className="space-y-5">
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

            <div className="lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-6">
                <FilterRail
                    title={zh ? '筛选' : 'Filters'}
                    activeCount={activeFilterCount}
                    sections={filterSections}
                    clearLabel={zh ? '清除' : 'Clear'}
                    onClear={clearKindFilters}
                    className="sticky top-4 hidden self-start lg:block"
                />

                <main className="min-w-0 space-y-5">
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
                        </div>

                        {filtersOpen && (
                            <div className="rounded-xl border border-black/[0.08] bg-white p-3 lg:hidden">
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
                                        <span className={cn('h-2 w-2 rounded-full', kindDotClass(kind))} />
                                        {kindLabel(kind, t, zh)}
                                    </FilterChip>
                                ))}
                                <button
                                    type="button"
                                    onClick={clearKindFilters}
                                    className="ml-1 text-[12px] text-neutral-500 underline-offset-2 hover:text-neutral-950 hover:underline"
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
                        <SectionTitle title={zh ? '任务类型' : 'Task types'} count={TASK_KINDS.filter((kind) => kind !== 'qa').length} />
                        <AssetGrid className="sm:grid-cols-2 xl:grid-cols-4">
                            {TASK_KINDS.filter((kind) => kind !== 'qa').map((kind) => {
                                const meta = KIND_META[kind]
                                const Icon = meta.icon
                                const runningCount = counts.runningByKind[kind]
                                return (
                                    <AssetCard
                                        key={kind}
                                        href={`/tasks/all?kind=${kind}`}
                                        title={kindLabel(kind, t, zh)}
                                        titleText={kindLabel(kind, t, zh)}
                                        description={kindDescription(kind, t, zh)}
                                        typeLabel={zh ? '任务类型' : 'Task kind'}
                                        typeIcon={<Icon className="h-3.5 w-3.5" />}
                                        typeIconClassName={kindIconClass(kind)}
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
                                        ariaLabel={kindLabel(kind, t, zh)}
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

function kindLabel(kind: TaskKind, t: (key: string, vars?: Record<string, string>) => string, zh: boolean) {
    const translated = t(KIND_META[kind].labelKey)
    if (translated !== KIND_META[kind].labelKey) return translated
    if (kind === 'routine') return zh ? '例行任务' : 'Routines'
    return kind
}

function kindDescription(kind: TaskKind, t: (key: string, vars?: Record<string, string>) => string, zh: boolean) {
    if (kind === 'analysis') return t('tasks.jobsDesc')
    if (kind === 'generation') return t('tasks.generationDesc')
    if (kind === 'agent') return t('tasks.agentDesc')
    if (kind === 'profile-card') return t('tasks.profileCardsDesc')
    if (kind === 'routine') return zh ? '跟踪周期性例行任务、触发和运行结果。' : 'Track recurring routines, triggers, and run results.'
    return zh ? '查看任务运行状态和最新活动。' : 'Review task status and recent activity.'
}

function kindIconClass(kind: TaskKind) {
    if (kind === 'analysis') return 'border-sky-100 bg-sky-50 text-sky-700'
    if (kind === 'generation') return 'border-violet-100 bg-violet-50 text-violet-700'
    if (kind === 'agent') return 'border-cyan-100 bg-cyan-50 text-cyan-700'
    if (kind === 'profile-card') return 'border-rose-100 bg-rose-50 text-rose-700'
    if (kind === 'routine') return 'border-emerald-100 bg-emerald-50 text-emerald-700'
    return 'border-teal-100 bg-teal-50 text-teal-700'
}

function kindDotClass(kind: TaskKind) {
    if (kind === 'analysis') return 'bg-sky-500'
    if (kind === 'generation') return 'bg-violet-500'
    if (kind === 'agent') return 'bg-cyan-500'
    if (kind === 'profile-card') return 'bg-rose-500'
    if (kind === 'routine') return 'bg-emerald-500'
    return 'bg-teal-500'
}
