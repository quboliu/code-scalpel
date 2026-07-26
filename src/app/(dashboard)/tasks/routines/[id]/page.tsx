'use client'

// 单条例程详情 —— schedule + 下次触发 + 连续成败 + 历次 Run 历史（task 202606100327）。

import { use, useState } from 'react'
import Link from 'next/link'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, ArrowLeft, Bot, Clock3, History, Pause, Play, RefreshCw, Zap } from 'lucide-react'
import { toast } from 'sonner'
import { api, type RoutineKind, type RoutineOrigin, type RoutineRun, type RoutineState } from '@/lib/api'
import { AssetGrid } from '@/components/hf/AssetGrid'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { PageHeader } from '@/components/hf/PageHeader'
import { TaskDataHealthNotice } from '@/components/tasks/task-data-health-notice'
import { Button } from '@/components/ui/button'
import { cn, formatDate } from '@/lib/utils'
import { useI18n, type Locale } from '@/lib/i18n'
import { statusTone, normalizeStatus } from '@/lib/tasks/types'
import { formatDurationMs } from '@/components/viz/theme'

// 超过该字符数的元数据值提供展开/收起控件；短值不出控件（P40 #3）。
const LONG_VALUE_THRESHOLD = 40

function fmt(s: string | undefined, locale: Locale): string {
    if (!s) return '—'
    const d = new Date(s)
    return Number.isNaN(d.getTime()) ? '—' : formatDate(s, locale)
}

export default function RoutineDetailPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = use(params)
    const { t, locale } = useI18n()
    const zh = locale === 'zh'

    const {
        data: routine,
        isLoading: routineLoading,
        isFetching: routineFetching,
        error: routineError,
        dataUpdatedAt: routineUpdatedAt,
        refetch: refetchRoutine,
    } = useQuery({
        queryKey: ['routine', id],
        queryFn: () => api.routines.get(id),
        refetchInterval: 15000,
    })
    const {
        data: runsData,
        isLoading: runsLoading,
        isFetching: runsFetching,
        error: runsError,
        dataUpdatedAt: runsUpdatedAt,
        refetch: refetchRuns,
    } = useQuery({
        queryKey: ['routine-runs', id],
        queryFn: () => api.routines.runs(id, 50),
        refetchInterval: 10000,
    })
    const runs: RoutineRun[] = runsData?.runs ?? []

    const qc = useQueryClient()
    // 错误文案：优先服务端返回的 message，否则用指定 i18n fallback（与 P39 列表一致）。
    const errorMessage = (err: unknown, fallbackKey: string) =>
        err instanceof Error && err.message ? err.message : t(fallbackKey)

    const trigger = useMutation({
        mutationFn: () => api.routines.trigger(id),
        onSuccess: async () => {
            await Promise.all([
                qc.invalidateQueries({ queryKey: ['routine-runs', id] }),
                qc.invalidateQueries({ queryKey: ['routine', id] }),
            ])
            toast.success(t('tasks.routines.triggerSuccess'))
        },
        onError: (err) => {
            toast.error(errorMessage(err, 'tasks.routines.triggerFailed'))
        },
    })
    const setState = useMutation({
        mutationFn: (state: 'enabled' | 'paused') => api.routines.update(id, { state }),
        onSuccess: () => qc.invalidateQueries({ queryKey: ['routine', id] }),
        onError: (err) => {
            toast.error(errorMessage(err, 'tasks.routines.stateUpdateFailed'))
        },
    })
    // enabled → paused；paused/completed → enabled。
    const nextState: 'enabled' | 'paused' | null = routine
        ? routine.state === 'enabled'
            ? 'paused'
            : 'enabled'
        : null

    return (
        <div className="space-y-5">
            <Link href="/tasks/routines" className="inline-flex items-center gap-1 text-sm text-neutral-500 hover:text-neutral-950">
                <ArrowLeft className="h-4 w-4" />
                {t('tasks.routines.detail.back')}
            </Link>

            <PageHeader
                title={routine?.name ?? t('tasks.routines.detail.title')}
                count={`${runs.length} ${zh ? '次运行' : runs.length === 1 ? 'run' : 'runs'}`}
                description={routine?.description || t('tasks.routines.detail.subtitle')}
                action={
                    routine && nextState ? (
                        <div role="group" aria-label={t('tasks.routines.detail.actions')} className="flex items-center gap-2">
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => trigger.mutate()}
                                isLoading={trigger.isPending}
                                className="gap-1.5"
                            >
                                <Zap className="h-3.5 w-3.5" />
                                {t('tasks.routines.action.trigger')}
                            </Button>
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => setState.mutate(nextState)}
                                isLoading={setState.isPending}
                                className="gap-1.5"
                            >
                                {routine.state === 'enabled' ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                                {routine.state === 'enabled' ? t('tasks.routines.action.pause') : t('tasks.routines.action.enable')}
                            </Button>
                        </div>
                    ) : undefined
                }
            />

            {routineLoading ? (
                <AssetGrid className="sm:grid-cols-2 xl:grid-cols-4">
                    {Array.from({ length: 8 }).map((_, index) => (
                        <CardSkeleton key={index} />
                    ))}
                </AssetGrid>
            ) : routineError && !routine ? (
                <EmptyState
                    icon={<AlertTriangle className="h-10 w-10" />}
                    title={t('tasks.routines.detail.loadError')}
                    description={routineError instanceof Error ? routineError.message : undefined}
                    action={
                        <Button
                            type="button"
                            size="sm"
                            onClick={() => refetchRoutine()}
                            isLoading={routineFetching}
                            className="gap-1.5 rounded-full px-3.5"
                        >
                            <RefreshCw className="h-3.5 w-3.5" />
                            {t('common.retry')}
                        </Button>
                    }
                />
            ) : routine ? (
                <>
                    {routineError ? (
                        <TaskDataHealthNotice variant="stale" testId="routine-detail-data-stale">
                            <p>{t('tasks.dataHealth.refreshFailedAt', { date: formatDate(new Date(routineUpdatedAt).toISOString(), locale) })}</p>
                        </TaskDataHealthNotice>
                    ) : null}
                    <AssetGrid className="sm:grid-cols-2 xl:grid-cols-4">
                        <InfoCard valueId="routine-detail-state" label={t('tasks.routines.detail.state')} value={routineStateLabel(routine.state, t)} tone={stateTone(routine.state)} />
                        <InfoCard valueId="routine-detail-kind" label={t('tasks.routines.detail.kind')} value={routineKindDetail(routine.kind, routine.handler_key, t)} />
                        <InfoCard valueId="routine-detail-schedule" label={t('tasks.routines.detail.schedule')} value={`${routine.schedule_kind}:${routine.schedule_expr}`} />
                        <InfoCard valueId="routine-detail-timezone" label={t('tasks.routines.detail.timezone')} value={routine.timezone} />
                        <InfoCard valueId="routine-detail-next-run" label={t('tasks.routines.detail.nextRun')} value={fmt(routine.next_run_at, locale)} />
                        <InfoCard valueId="routine-detail-last-run" label={t('tasks.routines.detail.lastRun')} value={fmt(routine.last_run_at, locale)} />
                        <InfoCard valueId="routine-detail-failures" label={t('tasks.routines.detail.failures')} value={String(routine.consecutive_failures)} tone={routine.consecutive_failures > 0 ? 'text-rose-700' : undefined} />
                        <InfoCard valueId="routine-detail-origin" label={t('tasks.routines.detail.origin')} value={routineOriginLabel(routine.origin, t)} />
                    </AssetGrid>

                    {routine.kind === 'agentic' && routine.prompt && (
                        <section className="space-y-2 rounded-xl border border-black/[0.07] bg-white p-4 shadow-sm">
                            <div className="flex items-center gap-2">
                                <span className="flex h-6 w-6 items-center justify-center rounded-md border border-cyan-100 bg-cyan-50 text-cyan-700">
                                    <Bot className="h-3.5 w-3.5" />
                                </span>
                                <h2 className="text-sm font-semibold text-neutral-900">{t('tasks.routines.detail.prompt')}</h2>
                            </div>
                            <div
                                tabIndex={0}
                                aria-label={t('tasks.routines.detail.prompt')}
                                className="max-h-[320px] overflow-y-auto"
                            >
                                <p className="whitespace-pre-wrap text-sm leading-6 text-neutral-700">{routine.prompt}</p>
                            </div>
                        </section>
                    )}
                </>
            ) : null}

            <section className="space-y-3 rounded-xl border border-black/[0.07] bg-white p-4 shadow-sm">
                <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-md border border-black/[0.06] bg-neutral-50 text-neutral-600">
                        <History className="h-3.5 w-3.5" />
                    </span>
                    <h2 className="text-sm font-semibold text-neutral-900">{t('tasks.routines.detail.history')}</h2>
                    <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] text-neutral-500">{runs.length}</span>
                    <span className="text-[11px] text-neutral-400">{t('tasks.routines.detail.historyWindow')}</span>
                </div>

                {runsLoading ? (
                    <div className="space-y-3">
                        {Array.from({ length: 3 }).map((_, index) => (
                            <CardSkeleton key={index} className="h-20" />
                        ))}
                    </div>
                ) : runsError && !runsData ? (
                    <EmptyState
                        icon={<AlertTriangle className="h-10 w-10" />}
                        title={t('tasks.routines.detail.runsLoadError')}
                        description={runsError instanceof Error ? runsError.message : undefined}
                        action={
                            <Button
                                type="button"
                                size="sm"
                                onClick={() => refetchRuns()}
                                isLoading={runsFetching}
                                className="gap-1.5 rounded-full px-3.5"
                            >
                                <RefreshCw className="h-3.5 w-3.5" />
                                {t('common.retry')}
                            </Button>
                        }
                        className="py-10"
                    />
                ) : runs.length === 0 ? (
                    <>
                        {runsError ? (
                            <TaskDataHealthNotice variant="stale" testId="routine-runs-data-stale">
                                <p>{t('tasks.dataHealth.refreshFailedAt', { date: formatDate(new Date(runsUpdatedAt).toISOString(), locale) })}</p>
                            </TaskDataHealthNotice>
                        ) : null}
                        <EmptyState
                            icon={<Clock3 className="h-10 w-10" />}
                            title={t('tasks.routines.detail.noRuns')}
                            description={t('tasks.routines.detail.noRunsDesc')}
                            className="py-10"
                        />
                    </>
                ) : (
                    <>
                        {runsError ? (
                            <TaskDataHealthNotice variant="stale" testId="routine-runs-data-stale">
                                <p>{t('tasks.dataHealth.refreshFailedAt', { date: formatDate(new Date(runsUpdatedAt).toISOString(), locale) })}</p>
                            </TaskDataHealthNotice>
                        ) : null}
                        <div className="flex flex-col divide-y divide-black/[0.06] overflow-hidden rounded-xl border border-black/[0.08]">
                            {runs.map((run) => (
                                <RunRow key={run.id} run={run} locale={locale} />
                            ))}
                        </div>
                    </>
                )}
            </section>
        </div>
    )
}

function InfoCard({
    label,
    value,
    valueId,
    tone,
}: {
    label: string
    value: string
    valueId: string
    tone?: string
}) {
    const { t } = useI18n()
    const [expanded, setExpanded] = useState(false)
    const isLong = value.length > LONG_VALUE_THRESHOLD
    return (
        <dl className="rounded-xl border border-black/[0.07] bg-white p-4 shadow-sm">
            <div className="space-y-1">
                <dt className="text-xs font-medium text-neutral-500">{label}</dt>
                <dd
                    id={valueId}
                    className={cn('break-words text-[15px] font-semibold text-neutral-950', tone, isLong && !expanded && 'line-clamp-2')}
                >
                    {value}
                </dd>
            </div>
            {isLong && (
                <div className="mt-1">
                    <button
                        type="button"
                        aria-expanded={expanded}
                        aria-controls={valueId}
                        onClick={() => setExpanded((prev) => !prev)}
                        className="text-xs font-medium text-neutral-500 hover:text-neutral-950 hover:underline"
                    >
                        {expanded ? t('tasks.routines.detail.collapse') : t('tasks.routines.detail.expand')}
                    </button>
                </div>
            )}
        </dl>
    )
}

function RunRow({ run, locale }: { run: RoutineRun; locale: Locale }) {
    const { t } = useI18n()
    const ns = normalizeStatus(run.status)
    return (
        <article aria-label={t('tasks.routines.detail.runLabel', { id: run.id })} className="px-4 py-3">
            <div className="flex flex-wrap items-center gap-2">
                <span className={cn('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold', statusTone(ns))}>
                    {run.status}
                </span>
                <span className="text-xs text-neutral-500">
                    {run.trigger === 'manual' ? t('tasks.routines.detail.triggerManual') : t('tasks.routines.detail.triggerScheduled')}
                </span>
                <span className="text-xs text-neutral-500">{fmt(run.created_at, locale)}</span>
                <span className="text-xs text-neutral-500">{formatDurationMs(run.duration_ms)}</span>
                {run.session_id && (
                    <Link
                        href="/tasks/agent"
                        aria-label={t('tasks.routines.detail.viewTraceForRun', { id: run.id })}
                        className="text-xs font-medium text-neutral-700 hover:text-neutral-950 hover:underline"
                    >
                        {t('tasks.routines.detail.viewTrace')}
                    </Link>
                )}
            </div>
            {run.error_message && <p className="mt-1 text-xs text-red-600">{run.error_message}</p>}
            {run.output_summary && (
                <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-xs leading-5 text-neutral-500">{run.output_summary}</p>
            )}
        </article>
    )
}

function routineKindDetail(
    kind: RoutineKind,
    handlerKey: string | undefined,
    t: (key: string, vars?: Record<string, string | number>) => string,
): string {
    return kind === 'agentic'
        ? t('tasks.routines.kind.agenticShort')
        : t('tasks.routines.kind.handlerWithKey', { key: handlerKey || '—' })
}

function routineOriginLabel(origin: RoutineOrigin, t: (key: string, vars?: Record<string, string | number>) => string): string {
    return t(`tasks.routines.origin.${origin}`)
}

function routineStateLabel(state: RoutineState, t: (key: string, vars?: Record<string, string | number>) => string): string {
    return t(`tasks.routines.state.${state}`)
}

function stateTone(state: RoutineState): string {
    if (state === 'enabled') return 'text-emerald-700'
    if (state === 'paused') return 'text-neutral-600'
    return 'text-slate-500'
}
