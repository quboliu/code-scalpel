'use client'

// 定时例程（Routine）管理页 —— task 202606100327, ADR 0017。
// 「监控任务那里」的管理入口：列出我的例程、手动新建、启停/触发/删除/查看详情。
// 也是「用户手动建」那条 origin 的入口（不一定走 Cody）。

import { useState } from 'react'
import { Activity, AlertTriangle, Plus, RefreshCw, Repeat, Search, SlidersHorizontal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { StatTile } from '@/components/viz/StatTile'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { ConfirmDialog } from '@/components/hf/ConfirmDialog'
import { EmptyState } from '@/components/hf/EmptyState'
import { FilterRail } from '@/components/hf/FilterRail'
import { PageHeader } from '@/components/hf/PageHeader'
import { TaskDataHealthNotice } from '@/components/tasks/task-data-health-notice'
import { cn } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'
import type { Routine } from '@/lib/api'
import { useAuthStore } from '@/stores/useAuthStore'
import { CreateForm } from './_components/create-routine-form'
import { routineKindLabel, routineOriginLabel, routineStateLabel } from './_components/routines-model'
import { FilterChip } from './_components/routines-ui'
import { RoutineRow } from './_components/routine-row'
import { useRoutines } from './_components/use-routines'

export default function RoutinesPage() {
    const { t, locale } = useI18n()
    const zh = locale === 'zh'
    const currentUserId = useAuthStore((s) => s.user?.id)
    const {
        showCreate,
        setShowCreate,
        filtersOpen,
        setFiltersOpen,
        filters,
        setFilters,
        routines,
        filtered,
        active,
        failing,
        isLoading,
        isFetching,
        error,
        refetch,
        runCellsByRoutine,
        recentRunsError,
        retryRecentRuns,
        invalidate,
        setState,
        trigger,
        remove,
        fork,
        activeFilterCount,
        hasFilters,
        clearFacets,
        clearAll,
        filterSections,
    } = useRoutines()
    const [deleteRoutine, setDeleteRoutine] = useState<Routine | null>(null)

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

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <StatTile label={t('tasks.routines.kpi.active')} value={String(active)} icon={Activity} tone={active > 0 ? 'good' : 'default'} />
                <StatTile label={t('tasks.routines.kpi.total')} value={String(routines.length)} icon={Repeat} />
                <StatTile label={t('tasks.routines.kpi.failing')} value={String(failing)} icon={AlertTriangle} tone={failing > 0 ? 'critical' : 'default'} />
            </div>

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

                    {recentRunsError && (
                        <TaskDataHealthNotice variant="unavailable" testId="routine-run-cells-unavailable">
                            <p className="flex-1">{t('tasks.routines.runCells.unavailable')}</p>
                            <button
                                type="button"
                                onClick={retryRecentRuns}
                                className="shrink-0 font-semibold underline underline-offset-2 hover:no-underline"
                            >
                                {t('observability.refresh')}
                            </button>
                        </TaskDataHealthNotice>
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
                                    forkPending={fork.isPending && fork.variables?.id === routine.id}
                                    onTrigger={() => trigger.mutate(routine.id)}
                                    triggerPending={trigger.isPending && trigger.variables === routine.id}
                                    onToggleState={() =>
                                        setState.mutate({
                                            id: routine.id,
                                            state: routine.state === 'enabled' ? 'paused' : 'enabled',
                                        })
                                    }
                                    statePending={setState.isPending && setState.variables?.id === routine.id}
                                    onDelete={() => setDeleteRoutine(routine)}
                                    deletePending={remove.isPending && remove.variables === routine.id}
                                />
                            ))}
                        </div>
                    )}
                </main>
            </div>

            <ConfirmDialog
                open={deleteRoutine !== null}
                title={t('tasks.routines.deleteDialogTitle')}
                description={deleteRoutine ? t('tasks.routines.deleteConfirm', { name: deleteRoutine.name }) : undefined}
                confirmLabel={t('tasks.routines.action.delete')}
                cancelLabel={t('common.cancel')}
                danger
                pending={remove.isPending && remove.variables === deleteRoutine?.id}
                onConfirm={() => {
                    if (deleteRoutine) {
                        remove.mutate(deleteRoutine.id, { onSuccess: () => setDeleteRoutine(null) })
                    }
                }}
                onCancel={() => setDeleteRoutine(null)}
            />
        </div>
    )
}
