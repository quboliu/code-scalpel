'use client'

// 定时例程（Routine）管理页 —— task 202606100327, ADR 0017。
// 「监控任务那里」的管理入口：列出我的例程、手动新建、启停/触发/删除/查看详情。
// 也是「用户手动建」那条 origin 的入口（不一定走 Cody）。

import { useMemo, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
    AlertTriangle,
    Bot,
    Check,
    Clock3,
    GitFork,
    Pause,
    Play,
    Plus,
    RefreshCw,
    Repeat,
    Search,
    SlidersHorizontal,
    Trash2,
    X,
    Zap,
} from 'lucide-react'
import { toast } from 'sonner'
import {
    api,
    type Routine,
    type RoutineCreateBody,
    type RoutineHandlerSpec,
    type RoutineKind,
    type RoutineOrigin,
    type RoutineScheduleKind,
    type RoutineState,
} from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { AssetCard } from '@/components/hf/AssetCard'
import { AssetGrid } from '@/components/hf/AssetGrid'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { FilterRail, type FilterRailSection } from '@/components/hf/FilterRail'
import { PageHeader } from '@/components/hf/PageHeader'
import { cn, formatDate } from '@/lib/utils'
import { StatusStrip, type StatusCell } from '@/components/viz/StatusStrip'
import { useI18n, type Locale } from '@/lib/i18n'
import { useAuthStore } from '@/stores/useAuthStore'

type RoutineFilters = {
    query: string
    kind: RoutineKind | 'all'
    origin: RoutineOrigin | 'all'
    state: RoutineState | 'all'
}

const ROUTINE_KINDS: RoutineKind[] = ['agentic', 'handler']
const ROUTINE_ORIGINS: RoutineOrigin[] = ['system', 'user', 'cody']
const ROUTINE_STATES: RoutineState[] = ['enabled', 'paused', 'completed']

function fmtDate(s: string | undefined, locale: Locale): string {
    if (!s) return '—'
    const d = new Date(s)
    if (Number.isNaN(d.getTime())) return '—'
    return formatDate(s, locale)
}

export default function RoutinesPage() {
    const { t, locale } = useI18n()
    const zh = locale === 'zh'
    const qc = useQueryClient()
    const currentUserId = useAuthStore((s) => s.user?.id)
    const [showCreate, setShowCreate] = useState(false)
    const [filtersOpen, setFiltersOpen] = useState(false)
    const [filters, setFilters] = useState<RoutineFilters>({
        query: '',
        kind: 'all',
        origin: 'all',
        state: 'all',
    })

    const { data, isLoading, isFetching, error, refetch } = useQuery({
        queryKey: ['routines'],
        queryFn: () => api.routines.list(),
        refetchInterval: 15000,
    })
    const recentRunsQuery = useQuery({
        queryKey: ['routine-recent-runs'],
        queryFn: () => api.routines.recentRuns(50),
        staleTime: 15000,
    })
    // 每条例程的近期运行成败色带（StatusStrip），扫一眼即知节律。
    const runCellsByRoutine = useMemo(() => {
        const map = new Map<string, StatusCell[]>()
        for (const run of recentRunsQuery.data?.runs ?? []) {
            const cells = map.get(run.routine_id) ?? []
            const status: StatusCell['status'] = run.status === 'success' ? 'success' : run.status === 'failed' || run.status === 'timeout' ? 'failed' : run.status === 'running' ? 'running' : run.status === 'pending' ? 'pending' : 'other'
            cells.push({ key: run.id, status, title: `${run.status}${run.duration_ms ? ` · ${Math.round(run.duration_ms / 1000)}s` : ''} · ${run.created_at}` })
            map.set(run.routine_id, cells)
        }
        return map
    }, [recentRunsQuery.data?.runs])
    const routines = data?.routines ?? []
    const active = routines.filter((r) => r.state === 'enabled').length
    const failing = routines.filter((r) => r.consecutive_failures > 0).length

    const invalidate = () => qc.invalidateQueries({ queryKey: ['routines'] })

    const setState = useMutation({
        mutationFn: ({ id, state }: { id: string; state: 'enabled' | 'paused' }) =>
            api.routines.update(id, { state }),
        onSuccess: invalidate,
    })
    const trigger = useMutation({
        mutationFn: (id: string) => api.routines.trigger(id),
    })
    const remove = useMutation({
        mutationFn: (id: string) => api.routines.remove(id),
        onSuccess: invalidate,
    })
    const fork = useMutation({
        mutationFn: (routine: Routine) => api.routines.fork(routine.id),
        onSuccess: (forked) => {
            invalidate()
            toast.success(t('tasks.routines.forkSuccess', { name: forked.name }))
        },
        onError: (err) => {
            toast.error(err instanceof Error && err.message ? err.message : t('tasks.routines.forkFailed'))
        },
    })

    const filtered = useMemo(() => {
        const q = filters.query.trim().toLowerCase()
        return routines.filter((routine) => {
            if (filters.kind !== 'all' && routine.kind !== filters.kind) return false
            if (filters.origin !== 'all' && routine.origin !== filters.origin) return false
            if (filters.state !== 'all' && routine.state !== filters.state) return false
            if (q) {
                const hay = [
                    routine.name,
                    routine.description || '',
                    routine.prompt || '',
                    routine.handler_key || '',
                    routine.schedule_expr,
                    routine.timezone,
                ]
                    .join(' ')
                    .toLowerCase()
                if (!hay.includes(q)) return false
            }
            return true
        })
    }, [filters, routines])

    const kindCounts = useMemo(() => countBy(routines, (routine) => routine.kind), [routines])
    const originCounts = useMemo(() => countBy(routines, (routine) => routine.origin), [routines])
    const stateCounts = useMemo(() => countBy(routines, (routine) => routine.state), [routines])

    const activeFilterCount =
        (filters.kind !== 'all' ? 1 : 0) +
        (filters.origin !== 'all' ? 1 : 0) +
        (filters.state !== 'all' ? 1 : 0)
    const hasFilters = activeFilterCount > 0 || filters.query.trim().length > 0
    const clearFacets = () => setFilters((current) => ({ ...current, kind: 'all', origin: 'all', state: 'all' }))
    const clearAll = () => setFilters({ query: '', kind: 'all', origin: 'all', state: 'all' })

    const filterSections: FilterRailSection[] = [
        {
            id: 'kind',
            title: t('tasks.routines.filter.kind'),
            items: [
                {
                    id: 'all',
                    label: t('tasks.routines.filter.allKinds'),
                    selected: filters.kind === 'all',
                    onToggle: () => setFilters({ ...filters, kind: 'all' }),
                    count: routines.length,
                    icon: <Check className="h-3.5 w-3.5" />,
                },
                ...ROUTINE_KINDS.map((kind) => ({
                    id: kind,
                    label: routineKindLabel(kind, t),
                    selected: filters.kind === kind,
                    onToggle: () => setFilters({ ...filters, kind }),
                    count: kindCounts.get(kind) ?? 0,
                    icon: kind === 'agentic' ? <Bot className="h-3.5 w-3.5" /> : <Repeat className="h-3.5 w-3.5" />,
                })),
            ],
        },
        {
            id: 'origin',
            title: t('tasks.routines.filter.origin'),
            items: [
                {
                    id: 'all',
                    label: t('tasks.routines.filter.allOrigins'),
                    selected: filters.origin === 'all',
                    onToggle: () => setFilters({ ...filters, origin: 'all' }),
                    count: routines.length,
                    icon: <Check className="h-3.5 w-3.5" />,
                },
                ...ROUTINE_ORIGINS.map((origin) => ({
                    id: origin,
                    label: routineOriginLabel(origin, t),
                    selected: filters.origin === origin,
                    onToggle: () => setFilters({ ...filters, origin }),
                    count: originCounts.get(origin) ?? 0,
                })),
            ],
        },
        {
            id: 'state',
            title: t('tasks.routines.filter.state'),
            items: [
                {
                    id: 'all',
                    label: t('tasks.routines.filter.allStates'),
                    selected: filters.state === 'all',
                    onToggle: () => setFilters({ ...filters, state: 'all' }),
                    count: routines.length,
                    icon: <Check className="h-3.5 w-3.5" />,
                },
                ...ROUTINE_STATES.map((state) => ({
                    id: state,
                    label: routineStateLabel(state, t),
                    selected: filters.state === state,
                    onToggle: () => setFilters({ ...filters, state }),
                    count: stateCounts.get(state) ?? 0,
                })),
            ],
        },
    ]

    return (
        <div className="space-y-5">
            <PageHeader
                title={t('layout.tasksRoutines')}
                count={`${filtered.length}${filtered.length !== routines.length ? ` / ${routines.length}` : ''} ${
                    zh ? '条例程' : filtered.length === 1 ? 'routine' : 'routines'
                }`}
                description={t('tasks.routines.subtitle')}
                action={
                    <div className="flex flex-wrap items-center justify-end gap-2">
                        <Button variant="outline" size="sm" onClick={() => refetch()} isLoading={isFetching} className="gap-1.5 rounded-full px-3.5">
                            <RefreshCw className="h-3.5 w-3.5" />
                            {t('observability.refresh')}
                        </Button>
                        <Button onClick={() => setShowCreate((value) => !value)} size="sm" className="gap-1.5 rounded-full px-3.5">
                            <Plus className="h-3.5 w-3.5" />
                            {showCreate ? t('tasks.routines.hideCreate') : t('tasks.routines.new')}
                        </Button>
                    </div>
                }
            />

            <AssetGrid className="sm:grid-cols-3 lg:grid-cols-3">
                <KpiCard label={t('tasks.routines.kpi.active')} value={active} tone={active > 0 ? 'text-emerald-700' : undefined} zh={zh} />
                <KpiCard label={t('tasks.routines.kpi.total')} value={routines.length} zh={zh} />
                <KpiCard label={t('tasks.routines.kpi.failing')} value={failing} tone={failing > 0 ? 'text-rose-700' : undefined} zh={zh} />
            </AssetGrid>

            {showCreate && (
                <CreateForm
                    onDone={() => {
                        setShowCreate(false)
                        invalidate()
                    }}
                />
            )}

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
                                placeholder={t('tasks.routines.searchPlaceholder')}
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
                            {filters.kind !== 'all' && (
                                <FilterChip onRemove={() => setFilters({ ...filters, kind: 'all' })} removeLabel={t('tasks.routines.removeFilter')}>
                                    {routineKindLabel(filters.kind, t)}
                                </FilterChip>
                            )}
                            {filters.origin !== 'all' && (
                                <FilterChip onRemove={() => setFilters({ ...filters, origin: 'all' })} removeLabel={t('tasks.routines.removeFilter')}>
                                    {routineOriginLabel(filters.origin, t)}
                                </FilterChip>
                            )}
                            {filters.state !== 'all' && (
                                <FilterChip onRemove={() => setFilters({ ...filters, state: 'all' })} removeLabel={t('tasks.routines.removeFilter')}>
                                    {routineStateLabel(filters.state, t)}
                                </FilterChip>
                            )}
                            {filters.query.trim() && (
                                <FilterChip onRemove={() => setFilters({ ...filters, query: '' })} removeLabel={t('tasks.routines.removeSearch')}>
                                    {filters.query.trim()}
                                </FilterChip>
                            )}
                            <button
                                type="button"
                                onClick={clearAll}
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
                            title={t('tasks.routines.loadError')}
                            description={error instanceof Error ? error.message : undefined}
                            action={
                                <Button size="sm" onClick={() => refetch()} isLoading={isFetching} className="gap-1.5 rounded-full px-3.5">
                                    <RefreshCw className="h-3.5 w-3.5" />
                                    {t('observability.refresh')}
                                </Button>
                            }
                        />
                    ) : filtered.length === 0 ? (
                        <EmptyState
                            icon={<Repeat className="h-10 w-10" />}
                            title={t(routines.length === 0 ? 'tasks.routines.emptyTitle' : 'tasks.routines.emptyFilteredTitle')}
                            description={t(routines.length === 0 ? 'tasks.routines.emptyDesc' : 'tasks.routines.emptyFilteredDesc')}
                            action={
                                routines.length === 0 ? (
                                    <Button size="sm" onClick={() => setShowCreate(true)} className="gap-1.5 rounded-full px-3.5">
                                        <Plus className="h-3.5 w-3.5" />
                                        {t('tasks.routines.new')}
                                    </Button>
                                ) : undefined
                            }
                        />
                    ) : (
                        <div className="flex flex-col divide-y divide-black/[0.06] overflow-hidden rounded-xl border border-black/[0.08] bg-white">
                            {filtered.map((routine) => (
                                <RoutineRow
                                    key={routine.id}
                                    routine={routine}
                                    runCells={runCellsByRoutine.get(routine.id) ?? []}
                                    locale={locale}
                                    currentUserId={currentUserId}
                                    onFork={() => fork.mutate(routine)}
                                    forkPending={fork.isPending}
                                    onTrigger={() => trigger.mutate(routine.id)}
                                    onToggleState={() =>
                                        setState.mutate({
                                            id: routine.id,
                                            state: routine.state === 'enabled' ? 'paused' : 'enabled',
                                        })
                                    }
                                    statePending={setState.isPending}
                                    onDelete={() => {
                                        if (window.confirm(t('tasks.routines.deleteConfirm', { name: routine.name }))) {
                                            remove.mutate(routine.id)
                                        }
                                    }}
                                    deletePending={remove.isPending}
                                />
                            ))}
                        </div>
                    )}
                </main>
            </div>
        </div>
    )
}

function RoutineRow({
    routine,
    locale,
    currentUserId,
    onFork,
    forkPending,
    onTrigger,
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
                <IconButton title={t('tasks.routines.action.trigger')} onClick={onTrigger}>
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

function KpiCard({ label, value, tone, zh }: { label: string; value: number; tone?: string; zh: boolean }) {
    return (
        <AssetCard
            title={<span className={cn('text-2xl font-bold tabular-nums text-neutral-950', tone)}>{value}</span>}
            titleText={String(value)}
            description={label}
            typeLabel={zh ? '指标' : 'Metric'}
            typeIcon={<Repeat className="h-3.5 w-3.5" />}
            typeIconClassName="border-emerald-100 bg-emerald-50 text-emerald-700"
            updatedLabel={zh ? '例程' : 'Routines'}
            tags={[{ key: 'label', label, variant: 'neutral' }]}
        />
    )
}

function CreateForm({ onDone }: { onDone: () => void }) {
    const { t } = useI18n()
    const [kind, setKind] = useState<RoutineKind>('agentic')
    const [name, setName] = useState('')
    const [prompt, setPrompt] = useState('')
    const [handlerKey, setHandlerKey] = useState('')
    const [scheduleKind, setScheduleKind] = useState<RoutineScheduleKind>('cron')
    const [scheduleExpr, setScheduleExpr] = useState('0 9 * * *')
    const [timezone, setTimezone] = useState('Asia/Singapore')
    const [error, setError] = useState('')

    const { data: handlersData } = useQuery({
        queryKey: ['routine-handlers'],
        queryFn: () => api.routines.handlers(),
    })
    const handlers: RoutineHandlerSpec[] = handlersData?.handlers ?? []

    const create = useMutation({
        mutationFn: (body: RoutineCreateBody) => api.routines.create(body),
        onSuccess: onDone,
        onError: (e: unknown) => setError(e instanceof Error ? e.message : t('tasks.routines.createFailed')),
    })

    const submit = () => {
        setError('')
        if (!name.trim()) return setError(t('tasks.routines.error.nameRequired'))
        const body: RoutineCreateBody = {
            name: name.trim(),
            kind,
            schedule_kind: scheduleKind,
            schedule_expr: scheduleExpr.trim(),
            timezone,
        }
        if (kind === 'agentic') {
            if (!prompt.trim()) return setError(t('tasks.routines.error.promptRequired'))
            body.prompt = prompt.trim()
        } else {
            if (!handlerKey) return setError(t('tasks.routines.error.handlerRequired'))
            body.handler_key = handlerKey
        }
        create.mutate(body)
    }

    return (
        <section className="space-y-3 rounded-xl border border-black/[0.07] bg-white p-4 shadow-sm">
            <div className="grid gap-3 md:grid-cols-2">
                <Field label={t('tasks.routines.form.name')}>
                    <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('tasks.routines.form.namePlaceholder')} />
                </Field>
                <Field label={t('tasks.routines.form.kind')}>
                    <select
                        className="h-9 w-full rounded-md border border-black/[0.08] bg-white px-2 text-sm outline-none focus:border-black/20 focus:ring-2 focus:ring-black/[0.05]"
                        value={kind}
                        onChange={(e) => setKind(e.target.value as RoutineKind)}
                    >
                        <option value="agentic">{t('tasks.routines.kind.agentic')}</option>
                        <option value="handler">{t('tasks.routines.kind.handler')}</option>
                    </select>
                </Field>
            </div>

            {kind === 'agentic' ? (
                <Field label={t('tasks.routines.form.prompt')}>
                    <textarea
                        className="min-h-[72px] w-full rounded-md border border-black/[0.08] bg-white p-2 text-sm outline-none focus:border-black/20 focus:ring-2 focus:ring-black/[0.05]"
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                        placeholder={t('tasks.routines.form.promptPlaceholder')}
                    />
                </Field>
            ) : (
                <Field label={t('tasks.routines.form.handler')}>
                    <select
                        className="h-9 w-full rounded-md border border-black/[0.08] bg-white px-2 text-sm outline-none focus:border-black/20 focus:ring-2 focus:ring-black/[0.05]"
                        value={handlerKey}
                        onChange={(e) => setHandlerKey(e.target.value)}
                    >
                        <option value="">{t('tasks.routines.form.chooseHandler')}</option>
                        {handlers.map((handler) => (
                            <option key={handler.key} value={handler.key}>
                                {handler.title} ({handler.key})
                            </option>
                        ))}
                    </select>
                </Field>
            )}

            <div className="grid gap-3 md:grid-cols-3">
                <Field label={t('tasks.routines.form.scheduleType')}>
                    <select
                        className="h-9 w-full rounded-md border border-black/[0.08] bg-white px-2 text-sm outline-none focus:border-black/20 focus:ring-2 focus:ring-black/[0.05]"
                        value={scheduleKind}
                        onChange={(e) => setScheduleKind(e.target.value as RoutineScheduleKind)}
                    >
                        <option value="cron">cron</option>
                        <option value="interval">{t('tasks.routines.schedule.interval')}</option>
                        <option value="once">{t('tasks.routines.schedule.once')}</option>
                    </select>
                </Field>
                <Field label={scheduleExprLabel(scheduleKind, t)}>
                    <Input value={scheduleExpr} onChange={(e) => setScheduleExpr(e.target.value)} />
                </Field>
                <Field label={t('tasks.routines.form.timezone')}>
                    <Input value={timezone} onChange={(e) => setTimezone(e.target.value)} />
                </Field>
            </div>

            {error && <p className="text-sm text-red-600">{error}</p>}
            <div className="flex flex-wrap justify-end gap-2">
                <Button variant="ghost" onClick={onDone}>{t('common.cancel')}</Button>
                <Button onClick={submit} disabled={create.isPending}>
                    {create.isPending ? t('tasks.routines.form.creating') : t('tasks.routines.form.submit')}
                </Button>
            </div>
            <p className="text-xs leading-5 text-neutral-500">{t('tasks.routines.form.constraints')}</p>
        </section>
    )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
    return (
        <label className="block space-y-1">
            <span className="text-xs font-medium text-neutral-500">{label}</span>
            {children}
        </label>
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

function countBy<T extends string>(routines: Routine[], pick: (routine: Routine) => T): Map<T, number> {
    const counts = new Map<T, number>()
    for (const routine of routines) {
        const key = pick(routine)
        counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    return counts
}

function routineKindLabel(kind: RoutineKind, t: (key: string, vars?: Record<string, string | number>) => string): string {
    return kind === 'agentic' ? t('tasks.routines.kind.agentic') : t('tasks.routines.kind.handler')
}

function routineOriginLabel(origin: RoutineOrigin, t: (key: string, vars?: Record<string, string | number>) => string): string {
    return t(`tasks.routines.origin.${origin}`)
}

function routineStateLabel(state: RoutineState, t: (key: string, vars?: Record<string, string | number>) => string): string {
    return t(`tasks.routines.state.${state}`)
}

function originTone(origin: RoutineOrigin): string {
    if (origin === 'system') return 'bg-neutral-100 text-neutral-600'
    if (origin === 'user') return 'bg-sky-100 text-sky-700'
    return 'bg-fuchsia-100 text-fuchsia-700'
}

function stateTone(state: RoutineState): string {
    if (state === 'enabled') return 'bg-emerald-100 text-emerald-700'
    if (state === 'paused') return 'bg-neutral-100 text-neutral-600'
    return 'bg-slate-100 text-slate-500'
}

function scheduleExprLabel(kind: RoutineScheduleKind, t: (key: string, vars?: Record<string, string | number>) => string): string {
    if (kind === 'cron') return t('tasks.routines.form.scheduleExprCron')
    if (kind === 'interval') return t('tasks.routines.form.scheduleExprInterval')
    return t('tasks.routines.form.scheduleExprOnce')
}
