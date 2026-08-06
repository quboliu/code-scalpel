'use client'

// Monitor Overview —— 运行仪表盘（task 202607050155-console-monitor-redesign）。
// 设计原则：KPI 用指标注册表驱动（新增指标 = 追加一条 metric 定义）；趋势/分布/
// 利用率/热点四张图卡全部来自既有端点 + 新时序端点；导航交给侧栏，页面只放信息。
import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { Activity, AlertTriangle, ArrowUpRight, CheckCircle2, Clock3, Coins, ListChecks, RefreshCw, XCircle } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/hf/EmptyState'
import { PageHeader } from '@/components/hf/PageHeader'
import { TaskRow } from '@/components/tasks/task-row'
import { UnifiedTaskSourceHealth } from '@/components/tasks/unified-task-source-health'
import { BarRow } from '@/components/viz/BarRow'
import { ColumnTrend, type TrendSeries } from '@/components/viz/ColumnTrend'
import { Donut } from '@/components/viz/Donut'
import { StatTile, type StatTileProps } from '@/components/viz/StatTile'
import { UtilBar } from '@/components/viz/UtilBar'
import { STATUS_COLORS, formatDurationMs, formatNumber, seriesColor } from '@/components/viz/theme'
import { api, type AgentObservabilityResponse, type ObservabilityOverview, type ObservabilityTimeseries } from '@/lib/api'
import { useUnifiedTasks } from '@/lib/tasks/useUnifiedTasks'
import { useI18n } from '@/lib/i18n'
import { cn, formatDate } from '@/lib/utils'

// 「更新于」相对时间：与轮询节奏同量级（5s 重算），超过 1 小时只保留绝对时间。
function relativeUpdateLabel(generatedAt: string, now: number, zh: boolean): string {
    const parsed = Date.parse(generatedAt)
    if (Number.isNaN(parsed)) return ''
    const diffSec = Math.max(0, Math.round((now - parsed) / 1000))
    if (diffSec < 5) return zh ? '刚刚' : 'just now'
    if (diffSec < 60) return zh ? `${diffSec} 秒前` : `${diffSec}s ago`
    const diffMin = Math.floor(diffSec / 60)
    if (diffMin < 60) return zh ? `${diffMin} 分钟前` : `${diffMin}m ago`
    return ''
}

const STATUS_DONUT_COLORS: Record<string, string> = {
    success: STATUS_COLORS.good,
    completed: STATUS_COLORS.good,
    failed: STATUS_COLORS.critical,
    error: STATUS_COLORS.critical,
    processing: '#2a78d6',
    running: '#2a78d6',
    pending: '#d1d5db',
    queued: '#d1d5db',
    stalled: STATUS_COLORS.warning,
}

export default function TasksOverviewPage() {
    const { locale } = useI18n()
    const zh = locale === 'zh'

    // 相对时间重算节拍（5s）：不改动任何轮询预算，只驱动「N 秒前」文案。
    const [now, setNow] = useState(() => Date.now())
    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 5000)
        return () => clearInterval(timer)
    }, [])

    const unified = useUnifiedTasks({ liveInterval: 3000 })
    // 与 useUnifiedTasks 共享缓存（同 queryKey），不额外打限流端点。
    const overviewQuery = useQuery<ObservabilityOverview>({ queryKey: ['observability-overview'], queryFn: () => api.observability.get(), staleTime: 15000 })
    const agentQuery = useQuery<AgentObservabilityResponse>({ queryKey: ['observability-agent'], queryFn: () => api.observability.getAgent(), staleTime: 15000 })
    // 时序：趋势不需要实时——挂载取一次，5 分钟内复用（观测限流预算内）。
    const timeseriesQuery = useQuery<ObservabilityTimeseries>({
        queryKey: ['observability-timeseries'],
        queryFn: () => api.observability.timeseries(14),
        staleTime: 5 * 60 * 1000,
        refetchOnWindowFocus: false,
    })

    const overview = overviewQuery.data
    const agent = agentQuery.data
    const timeseries = timeseriesQuery.data

    const seriesByKey = useMemo(() => {
        const map = new Map<string, number[]>()
        for (const series of timeseries?.series ?? []) map.set(series.key, series.points)
        return map
    }, [timeseries])

    // ── KPI 指标注册表：新增指标 = 追加一条定义 ──────────────────────────────
    const metrics = useMemo<StatTileProps[]>(() => {
        const spark = (key: string) => seriesByKey.get(key)
        const sumLast = (key: string, lastN = 1) => {
            const points = seriesByKey.get(key)
            if (!points) return undefined
            return points.slice(-lastN).reduce((sum, v) => sum + v, 0)
        }
        const failedToday = (sumLast('jobs.failed') ?? 0) + (sumLast('sessions.failed') ?? 0) + (sumLast('routine_runs.failed') ?? 0)
        const tokens14d = (seriesByKey.get('tokens.total') ?? []).reduce((sum, v) => sum + v, 0)
        return [
            {
                label: zh ? '运行中' : 'Running',
                value: String(unified.running.length),
                icon: Activity,
                hint: zh ? '实时（3s 轮询）' : 'Live (3s poll)',
                spark: spark('sessions.total'),
                sparkColor: '#2a78d6',
                testId: 'kpi-running',
            },
            {
                label: zh ? '停滞' : 'Stalled',
                value: String(unified.counts.stalled ?? 0),
                icon: AlertTriangle,
                tone: (unified.counts.stalled ?? 0) > 0 ? 'warning' : 'default',
                hint: zh ? '超 15 分钟无心跳' : 'No heartbeat > 15 min',
                href: '/tasks/all?status=stalled',
                testId: 'kpi-stalled',
            },
            {
                label: zh ? '今日失败' : 'Failed today',
                value: String(failedToday),
                icon: XCircle,
                tone: failedToday > 0 ? 'critical' : 'default',
                spark: spark('jobs.failed'),
                sparkColor: STATUS_COLORS.critical,
                href: '/tasks/all?status=failed',
                testId: 'kpi-failed',
            },
            {
                label: zh ? '会话成功率' : 'Session success',
                // 0 会话时成功率无意义：显示 — 中性态，不渲染 0% 橙色警示（新账号空态误导）。
                value: agent && agent.summary.sessions_total > 0 ? `${Math.round((agent.summary.success_rate ?? 0) * 100)}%` : '—',
                icon: CheckCircle2,
                tone:
                    agent && agent.summary.sessions_total > 0
                        ? agent.summary.success_rate >= 0.9 ? 'good' : agent.summary.success_rate < 0.6 ? 'warning' : 'default'
                        : 'default',
                hint: agent && agent.summary.sessions_total > 0 ? `${agent.summary.sessions_success}/${agent.summary.sessions_total}` : undefined,
                href: '/tasks/agent',
            },
            {
                label: zh ? '平均会话耗时' : 'Avg session',
                value: agent ? formatDurationMs(agent.summary.avg_duration_ms) : '—',
                icon: Clock3,
                hint: agent ? (zh ? `平均 ${Math.round(agent.summary.avg_step_count)} 步` : `avg ${Math.round(agent.summary.avg_step_count)} steps`) : undefined,
                href: '/tasks/agent',
            },
            {
                label: zh ? 'Token（14 天）' : 'Tokens (14d)',
                value: formatNumber(tokens14d),
                icon: Coins,
                spark: spark('tokens.total'),
                sparkColor: '#4a3aa7',
                href: '/tack/llm',
            },
        ]
    }, [agent, seriesByKey, unified.counts.stalled, unified.running.length, zh])

    // ── 趋势堆叠系列（注册式：加一种任务类型 = 追加一条） ─────────────────────
    const trendSeries = useMemo<TrendSeries[]>(() => {
        const defs: Array<{ key: string; label: string }> = [
            { key: 'jobs.total', label: zh ? '分析' : 'Analysis' },
            { key: 'sessions.total', label: 'Agent' },
            { key: 'routine_runs.total', label: zh ? '例程' : 'Routines' },
            { key: 'generation.total', label: zh ? '生成' : 'Generation' },
        ]
        return defs
            .map((def, index) => ({ key: def.key, label: def.label, color: seriesColor(index), points: seriesByKey.get(def.key) ?? [] }))
            .filter((series) => series.points.length > 0)
    }, [seriesByKey, zh])

    const statusDonut = (overview?.jobs.by_status ?? [])
        .filter((item) => item.count > 0)
        .map((item) => ({ label: item.key, value: item.count, color: STATUS_DONUT_COLORS[item.key] ?? '#94a3b8' }))
    const languageBars = (overview?.jobs.by_language ?? [])
        .filter((item) => item.count > 0)
        .map((item, index) => ({ label: item.key || 'unknown', value: item.count, color: seriesColor(index) }))
    const toolBars = (agent?.tool_stats ?? [])
        .slice()
        .sort((a, b) => b.call_count - a.call_count)
        .map((tool, index) => ({
            label: tool.tool_name,
            value: tool.call_count,
            color: tool.error_rate > 0.2 ? STATUS_COLORS.serious : seriesColor(index % 2),
            note: tool.error_count > 0 ? `${Math.round(tool.error_rate * 100)}% err` : undefined,
        }))

    const stalledTasks = unified.tasks.filter((task) => task.status === 'stalled')
    const updatedRelative = unified.generatedAt ? relativeUpdateLabel(unified.generatedAt, now, zh) : ''

    return (
        <div className="space-y-5">
            <PageHeader
                title={zh ? '运行总览' : 'Overview'}
                count={`${unified.tasks.length} ${zh ? '任务' : 'tasks'}`}
                description={zh ? '分析、生成、Agent 会话与例程的实时运行仪表盘。' : 'Live dashboard across analysis jobs, generation, agent sessions and routines.'}
                action={
                    <div className="flex items-center gap-2">
                        {unified.generatedAt ? (
                            <span className="text-[11px] text-gray-400" data-testid="monitor-updated-at">
                                {zh ? '更新于' : 'Updated'} {formatDate(unified.generatedAt, locale)}
                                {updatedRelative ? (zh ? `（${updatedRelative}）` : ` (${updatedRelative})`) : ''}
                            </span>
                        ) : null}
                        <Button type="button" size="sm" variant="outline" className="gap-1.5" onClick={() => unified.refetch()} disabled={unified.isFetching}>
                            <RefreshCw className={unified.isFetching ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'} />
                            {zh ? '刷新' : 'Refresh'}
                        </Button>
                    </div>
                }
            />

            <UnifiedTaskSourceHealth
                unavailableSources={unified.unavailableSources}
                staleSources={unified.staleSources}
            />

            {/* KPI 行（注册表渲染） */}
            <div className="grid grid-cols-6 gap-3" data-testid="monitor-kpis">
                {metrics.map((metric) => (
                    <StatTile key={metric.label} {...metric} />
                ))}
            </div>

            {/* 趋势 + 分布 */}
            <div className="grid gap-4 xl:grid-cols-3">
                <section className="rounded-xl border border-gray-200 bg-white p-4 xl:col-span-2" data-testid="monitor-trend">
                    <header className="mb-3 flex items-center justify-between">
                        <h2 className="text-sm font-semibold text-gray-950">{zh ? '近 14 天吞吐' : 'Throughput · 14 days'}</h2>
                        <span className="text-[11px] text-gray-400">{zh ? '按天 · 按任务类型堆叠' : 'daily · stacked by kind'}</span>
                    </header>
                    {timeseriesQuery.isLoading ? (
                        <div className="h-[160px] animate-pulse rounded-lg bg-gray-50" />
                    ) : trendSeries.length > 0 ? (
                        <ColumnTrend days={timeseries?.days ?? []} series={trendSeries} height={160} />
                    ) : (
                        <p className="py-10 text-center text-xs text-gray-400">{zh ? '暂无趋势数据' : 'No trend data yet'}</p>
                    )}
                </section>
                <section className="space-y-4">
                    <div className="rounded-xl border border-gray-200 bg-white p-4" data-testid="monitor-status-donut">
                        <h2 className="mb-3 text-sm font-semibold text-gray-950">{zh ? '分析任务状态' : 'Job status'}</h2>
                        <Donut data={statusDonut} centerLabel={zh ? '任务' : 'jobs'} size={110} />
                    </div>
                    <div className="rounded-xl border border-gray-200 bg-white p-4">
                        <h2 className="mb-3 text-sm font-semibold text-gray-950">{zh ? '语言分布' : 'By language'}</h2>
                        <BarRow data={languageBars} maxItems={6} />
                    </div>
                </section>
            </div>

            {/* 资源利用 + 工具热点 */}
            <div className="grid gap-4 xl:grid-cols-2">
                <section className="rounded-xl border border-gray-200 bg-white p-4" data-testid="monitor-pools">
                    <header className="mb-3 flex items-center justify-between">
                        <h2 className="text-sm font-semibold text-gray-950">{zh ? 'Worker 池利用率' : 'Worker pools'}</h2>
                        <Link href="/tasks/services" className="flex items-center gap-0.5 text-[11px] text-gray-400 hover:text-gray-700">
                            {zh ? '服务健康' : 'Services'} <ArrowUpRight className="h-3 w-3" />
                        </Link>
                    </header>
                    <div className="space-y-2">
                        {(overview?.worker_pools ?? []).map((pool) => (
                            <UtilBar key={pool.language} label={pool.language} busy={pool.busy} size={pool.pool_size} queueDepth={pool.queue_depth} available={pool.available} />
                        ))}
                        {!overview?.worker_pools?.length ? <p className="py-4 text-center text-xs text-gray-400">—</p> : null}
                    </div>
                </section>
                <section className="rounded-xl border border-gray-200 bg-white p-4" data-testid="monitor-tools">
                    <header className="mb-3 flex items-center justify-between">
                        <h2 className="text-sm font-semibold text-gray-950">{zh ? '工具调用热点 Top 8' : 'Tool hotspots · top 8'}</h2>
                        <Link href="/tasks/agent" className="flex items-center gap-0.5 text-[11px] text-gray-400 hover:text-gray-700">
                            Agent <ArrowUpRight className="h-3 w-3" />
                        </Link>
                    </header>
                    <BarRow data={toolBars} maxItems={8} />
                </section>
            </div>

            {/* 运行中 + 停滞 */}
            <section data-testid="monitor-running">
                <header className="mb-2 flex items-center justify-between">
                    <h2 className="flex items-center gap-2 text-sm font-semibold text-gray-950">
                        <Activity className="h-4 w-4 text-blue-600" /> {zh ? '运行中' : 'In progress'}
                        <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600">{unified.running.length}</span>
                    </h2>
                    <Link href="/tasks/all" className="flex items-center gap-0.5 text-[11px] text-gray-400 hover:text-gray-700">
                        {zh ? '全部任务' : 'All tasks'} <ArrowUpRight className="h-3 w-3" />
                    </Link>
                </header>
                {unified.running.length === 0 ? (
                    <EmptyState
                        icon={<ListChecks className="h-8 w-8" />}
                        title={zh ? '当前没有运行中的任务' : 'Nothing running'}
                        description={zh ? '新任务启动后会实时出现在这里。' : 'New tasks appear here the moment they start.'}
                        className="py-8"
                    />
                ) : (
                    <div
                        className={cn('space-y-2', unified.running.length > 8 && 'max-h-[480px] overflow-y-auto pr-1')}
                        data-testid="monitor-running-list"
                        tabIndex={unified.running.length > 8 ? 0 : undefined}
                        aria-label={unified.running.length > 8 ? (zh ? '运行中任务列表，可滚动' : 'Running tasks, scrollable') : undefined}
                    >
                        {unified.running.map((task) => (
                            <TaskRow key={`${task.kind}-${task.id}`} task={task} onStop={task.canStop ? unified.stopTask : undefined} showLive />
                        ))}
                    </div>
                )}
            </section>

            {stalledTasks.length > 0 ? (
                <section data-testid="monitor-stalled">
                    <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-amber-700">
                        <AlertTriangle className="h-4 w-4" /> {zh ? '停滞任务' : 'Stalled'}
                        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700">{stalledTasks.length}</span>
                    </h2>
                    <div className="space-y-2">
                        {stalledTasks.slice(0, 8).map((task) => (
                            <TaskRow key={`${task.kind}-${task.id}`} task={task} />
                        ))}
                    </div>
                    {stalledTasks.length > 8 ? (
                        <Link
                            href="/tasks/all?status=stalled"
                            className="mt-2 inline-flex items-center gap-0.5 text-[11px] font-medium text-amber-700 hover:text-amber-900"
                            data-testid="monitor-stalled-view-all"
                        >
                            {zh ? `查看全部 ${stalledTasks.length} 条停滞` : `View all ${stalledTasks.length} stalled`} <ArrowUpRight className="h-3 w-3" />
                        </Link>
                    ) : null}
                </section>
            ) : null}
        </div>
    )
}
