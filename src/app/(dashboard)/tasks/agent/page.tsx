'use client'

import { StatTile, type StatTileProps } from '@/components/viz/StatTile'
import { Donut } from '@/components/viz/Donut'
import { seriesColor } from '@/components/viz/theme'
import { Coins } from 'lucide-react'
import { Suspense, useEffect, useRef, type ReactNode } from 'react'
import { useSearchParams } from 'next/navigation'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, Bot, GitBranch, RefreshCw, Wrench, Zap, type LucideIcon } from 'lucide-react'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { AssetCard, type AssetCardTag } from '@/components/hf/AssetCard'
import { AssetGrid } from '@/components/hf/AssetGrid'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { PageHeader } from '@/components/hf/PageHeader'
import { TaskDataHealthNotice } from '@/components/tasks/task-data-health-notice'
import { cn, formatDate } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'
import { normalizeStatus, statusTone } from '@/lib/tasks/types'

function formatDuration(ms: number): string {
    if (ms < 1000) return `${Math.round(ms)}ms`
    if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`
    return `${(ms / 60000).toFixed(1)}m`
}

function formatTokens(n: number): string {
    if (n < 1000) return String(n)
    if (n < 1000000) return `${(n / 1000).toFixed(1)}k`
    return `${(n / 1000000).toFixed(2)}M`
}

export default function TasksAgentPage() {
    return (
        // useSearchParams 需要 Suspense 边界（Next 15）；fallback 与加载骨架同构。
        <Suspense
            fallback={
                <div className="space-y-5">
                    <div className="grid grid-cols-5 gap-4">
                        {Array.from({ length: 5 }).map((_, i) => (
                            <CardSkeleton key={i} />
                        ))}
                    </div>
                    <CardSkeleton className="h-72" />
                </div>
            }
        >
            <TasksAgentView />
        </Suspense>
    )
}

function TasksAgentView() {
    const { t, locale } = useI18n()
    const zh = locale === 'zh'
    const searchParams = useSearchParams()
    // P40 #6 v1：/tasks/agent?session=<id> 深链——仅在已加载的 recent 列表内定位，
    // 不虚构按 id 查询会话的后端端点（v2 属 B7 后端登记）。
    const sessionParam = searchParams.get('session')

    const { data, isLoading, error, refetch, isFetching } = useQuery({
        queryKey: ['observability-agent'],
        queryFn: () => api.observability.getAgent(),
        // 与 useUnifiedTasks 同限流桶（0.2 req/s），5s 单页即超支 —— 统一 15s。
        refetchInterval: 15000,
    })

    const locatedSessionId = sessionParam && data?.recent.some((session) => session.id === sessionParam) ? sessionParam : null
    const highlightedRowRef = useRef<HTMLTableRowElement | null>(null)
    useEffect(() => {
        // 定位成功时滚动到该行；instant（auto）滚动，无动画，reduced-motion 无需特判。
        highlightedRowRef.current?.scrollIntoView?.({ block: 'center' })
    }, [locatedSessionId])

    const pageHeader = (
        <PageHeader
            title={t('layout.tasksAgent')}
            count={data ? `${data.recent.length} ${zh ? '个最近会话' : data.recent.length === 1 ? 'recent session' : 'recent sessions'}` : undefined}
            description={t('tasks.agentDesc')}
            action={
                <div className="flex items-center gap-2">
                    {data ? (
                        <span className="text-[11px] text-gray-400" data-testid="agent-updated-at">
                            {t('observability.lastUpdated', { date: formatDate(data.generated_at, locale) })}
                        </span>
                    ) : null}
                    <Button variant="outline" size="sm" onClick={() => refetch()} isLoading={isFetching} className="gap-1.5 rounded-full px-3.5">
                        <RefreshCw className="h-3.5 w-3.5" />
                        {t('observability.refresh')}
                    </Button>
                </div>
            }
        />
    )

    if (isLoading) {
        return (
            <div className="space-y-5">
                {pageHeader}
                <div className="grid grid-cols-5 gap-4">
                    {Array.from({ length: 5 }).map((_, i) => (
                        <CardSkeleton key={i} />
                    ))}
                </div>
                <CardSkeleton className="h-72" />
            </div>
        )
    }

    if (!data) {
        return (
            <div className="space-y-5">
                {pageHeader}
                <EmptyState
                    icon={<AlertTriangle className="h-10 w-10" />}
                    title={t('observability.loadError')}
                    description={error instanceof Error ? error.message : undefined}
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

    const { summary } = data

    // 与 P36 会话成功率 KPI 同规则：≥90% good、<60% warning；0 会话不渲染警示色。
    const successRateTone: StatTileProps['tone'] =
        summary.sessions_total > 0
            ? summary.success_rate >= 0.9 ? 'good' : summary.success_rate < 0.6 ? 'warning' : 'default'
            : 'default'

    const summaryCards: Array<{ label: string; value: string | number; tone?: StatTileProps['tone']; testId?: string }> = [
        { label: t('agent.obs.sessionsTotal'), value: summary.sessions_total },
        { label: t('agent.obs.successRate'), value: `${(summary.success_rate * 100).toFixed(1)}%`, tone: successRateTone, testId: 'agent-success-rate' },
        { label: t('agent.obs.avgDuration'), value: formatDuration(summary.avg_duration_ms) },
        { label: t('agent.obs.avgSteps'), value: summary.avg_step_count.toFixed(1) },
        { label: t('agent.obs.totalTokens'), value: formatTokens(summary.total_prompt_tokens + summary.total_completion_tokens) },
    ]

    return (
        <div className="space-y-5">
            {pageHeader}

            {error ? (
                <TaskDataHealthNotice variant="stale" testId="agent-data-stale">
                    <p>{t('tasks.dataHealth.refreshFailedAt', { date: formatDate(data.generated_at, locale) })}</p>
                </TaskDataHealthNotice>
            ) : null}

            <div className="grid grid-cols-5 gap-4">
                {summaryCards.map((item) => (
                    <MetricCard key={item.label} label={item.label} value={item.value} tone={item.tone} testId={item.testId} zh={zh} />
                ))}
            </div>

            <Panel>
                <SectionTitle icon={Wrench} title={t('agent.obs.toolStats')} />
                {data.tool_stats.length === 0 ? (
                    <EmptyInline>{t('agent.obs.noToolStats')}</EmptyInline>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-b border-black/[0.06] text-left text-[11px] font-semibold uppercase tracking-wide text-neutral-500">
                                    <th scope="col" className="pb-2 pr-4">{t('agent.obs.toolName')}</th>
                                    <th scope="col" className="pb-2 pr-4 text-right">{t('agent.obs.callCount')}</th>
                                    <th scope="col" className="pb-2 pr-4 text-right">{t('agent.obs.avgDurationMs')}</th>
                                    <th scope="col" className="pb-2 pr-4 text-right">{t('agent.obs.errorCount')}</th>
                                    <th scope="col" className="pb-2 text-right">{t('agent.obs.errorRate')}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {data.tool_stats.map((tool) => (
                                    <tr key={tool.tool_name} className="border-b border-black/[0.06] last:border-0">
                                        <td className="py-2.5 pr-4">
                                            <span className="font-mono text-[13px] font-medium text-neutral-950">{tool.tool_name}</span>
                                        </td>
                                        <td className="py-2.5 pr-4 text-right font-semibold tabular-nums text-neutral-950">{tool.call_count}</td>
                                        <td className="py-2.5 pr-4 text-right tabular-nums text-neutral-500">{formatDuration(tool.avg_duration_ms)}</td>
                                        <td className="py-2.5 pr-4 text-right tabular-nums">
                                            <span className={tool.error_count > 0 ? 'font-semibold text-red-600' : 'text-neutral-500'}>
                                                {tool.error_count}
                                            </span>
                                        </td>
                                        <td className="py-2.5 text-right tabular-nums">
                                            <span className={tool.error_rate > 0.05 ? 'font-semibold text-red-600' : 'text-neutral-500'}>
                                                {(tool.error_rate * 100).toFixed(1)}%
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
                {data.tool_stats.length > 0 ? (
                    <p className="text-[11px] text-neutral-400" data-testid="agent-error-rate-note">{t('agent.obs.errorRateThresholdNote')}</p>
                ) : null}
            </Panel>

            <div className="grid gap-4 xl:grid-cols-2">
                <Panel>
                    <SectionTitle icon={Zap} title={t('agent.obs.tokenConsumption')} />
                    <AssetGrid className="sm:grid-cols-2 lg:grid-cols-2">
                        <MetricCard
                            label={t('agent.obs.promptTokens')}
                            value={formatTokens(summary.total_prompt_tokens)}
                            icon={Zap}
                            iconClassName="border-cyan-100 bg-cyan-50 text-cyan-700"
                            zh={zh}
                        />
                        <MetricCard
                            label={t('agent.obs.completionTokens')}
                            value={formatTokens(summary.total_completion_tokens)}
                            icon={Zap}
                            iconClassName="border-violet-100 bg-violet-50 text-violet-700"
                            zh={zh}
                        />
                    </AssetGrid>
                </Panel>

                <Panel>
                    <SectionTitle icon={GitBranch} title={t('agent.obs.workflows')} />
                    <div className="grid gap-2">
                        {data.workflows.length === 0 ? (
                            <EmptyInline>{t('agent.obs.noWorkflows')}</EmptyInline>
                        ) : (
                            data.workflows.map((wf, i) => (
                                <div key={i} className="flex items-center justify-between gap-3 rounded-lg border border-black/[0.07] bg-white px-3 py-2.5">
                                    <div className="flex min-w-0 flex-wrap items-center gap-1">
                                        {wf.sequence.map((tool, j) => (
                                            // 相邻工具名+箭头为不拆分组：长链整体 wrap，箭头不与工具名拆行。
                                            <span key={j} className="flex items-center gap-1 whitespace-nowrap">
                                                <code className="rounded-md border border-black/[0.06] bg-neutral-50 px-1.5 py-0.5 font-mono text-[11px] font-medium text-neutral-700">
                                                    {tool}
                                                </code>
                                                {j < wf.sequence.length - 1 && (
                                                    <span className="text-xs text-neutral-400" aria-hidden="true">→</span>
                                                )}
                                            </span>
                                        ))}
                                    </div>
                                    <span className="shrink-0 rounded-full border border-black/[0.06] bg-neutral-50 px-2 py-0.5 text-[11px] font-semibold text-neutral-600">
                                        {wf.count}×
                                    </span>
                                </div>
                            ))
                        )}
                    </div>
                </Panel>
            </div>

            {Object.keys(data.tokens_by_phase ?? {}).length > 0 ? (
                <Panel>
                    <SectionTitle icon={Coins} title={zh ? 'Token 按阶段分布' : 'Tokens by phase'} />
                    <Donut
                        data={Object.entries(data.tokens_by_phase).filter(([, value]) => value > 0).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([phase, value], index) => ({ label: phase, value, color: seriesColor(index) }))}
                        centerLabel="tokens"
                        size={104}
                    />
                </Panel>
            ) : null}

            <Panel>
                <SectionTitle icon={Bot} title={t('agent.obs.recentSessions')} />
                {sessionParam ? (
                    locatedSessionId ? (
                        <p role="status" className="text-xs text-sky-700" data-testid="agent-session-located">
                            {t('agent.obs.sessionLocated', { id: sessionParam })}
                        </p>
                    ) : (
                        <TaskDataHealthNotice variant="stale" testId="agent-session-not-found">
                            <p className="break-all">{t('agent.obs.sessionNotInRecent', { id: sessionParam })}</p>
                        </TaskDataHealthNotice>
                    )
                ) : null}
                {data.recent.length === 0 ? (
                    <EmptyInline>{t('agent.obs.noSessions')}</EmptyInline>
                ) : (
                    <div className="overflow-x-auto" data-testid="agent-sessions-table">
                        <table className="w-full text-left text-[13px]">
                            <thead>
                                <tr className="border-b border-gray-200 text-[11px] uppercase tracking-wide text-gray-500">
                                    <th scope="col" className="py-1.5 pr-3 font-semibold">{zh ? '状态' : 'Status'}</th>
                                    <th scope="col" className="py-1.5 pr-3 font-semibold">{zh ? '项目' : 'Project'}</th>
                                    <th scope="col" className="py-1.5 pr-3 font-semibold">{zh ? '类型/策略' : 'Type / strategy'}</th>
                                    <th scope="col" className="py-1.5 pr-3 text-right font-semibold">{zh ? '耗时' : 'Duration'}</th>
                                    <th scope="col" className="py-1.5 pr-3 text-right font-semibold">{zh ? '步数' : 'Steps'}</th>
                                    <th scope="col" className="py-1.5 pr-3 text-right font-semibold">{zh ? '工具' : 'Tools'}</th>
                                    <th scope="col" className="py-1.5 pr-3 text-right font-semibold">Tokens</th>
                                    <th scope="col" className="py-1.5 font-semibold">{zh ? '时间' : 'When'}</th>
                                </tr>
                            </thead>
                            <tbody>
                                {data.recent.map((session) => {
                                    const failed = normalizeStatus(session.status) === 'failed'
                                    const highlighted = locatedSessionId === session.id
                                    return (
                                        <tr
                                            key={session.id}
                                            ref={highlighted ? highlightedRowRef : undefined}
                                            aria-current={highlighted ? 'true' : undefined}
                                            data-testid={highlighted ? 'agent-session-highlight' : undefined}
                                            className={cn('border-b border-gray-50 last:border-0 hover:bg-gray-50/60', highlighted && 'bg-sky-50 hover:bg-sky-50')}
                                            title={session.error_message || session.id}
                                        >
                                            <td className="py-1.5 pr-3">
                                                <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-semibold', statusTone(normalizeStatus(session.status)))}>
                                                    {session.status}
                                                </span>
                                            </td>
                                            <td className="max-w-[180px] truncate py-1.5 pr-3 font-medium text-gray-900">
                                                <a href={`/codesets/${session.project_id}`} className="hover:underline">{session.project_name || session.project_id.slice(0, 8)}</a>
                                            </td>
                                            <td className="max-w-[150px] truncate py-1.5 pr-3 text-gray-500">{session.task_type}{session.strategy ? ` · ${session.strategy}` : ''}</td>
                                            <td className="py-1.5 pr-3 text-right font-mono tabular-nums text-gray-700">{session.total_duration_ms ? `${(session.total_duration_ms / 1000).toFixed(1)}s` : '—'}</td>
                                            <td className="py-1.5 pr-3 text-right font-mono tabular-nums text-gray-700">{session.step_count}</td>
                                            <td className="py-1.5 pr-3 text-right font-mono tabular-nums">
                                                <span className="text-gray-700">{session.total_tool_calls}</span>
                                                {session.total_tool_errors > 0 ? <span className="ml-1 text-red-600">({session.total_tool_errors}✗)</span> : null}
                                            </td>
                                            <td className="py-1.5 pr-3 text-right font-mono tabular-nums text-gray-700">{((session.total_prompt_tokens + session.total_completion_tokens) / 1000).toFixed(1)}k</td>
                                            <td className={cn('whitespace-nowrap py-1.5 text-[11px]', failed ? 'text-red-500' : 'text-gray-400')}>{formatDate(session.created_at, locale)}</td>
                                        </tr>
                                    )
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </Panel>
        </div>
    )
}

function MetricCard({
    label,
    value,
    icon: Icon,
    iconClassName: _iconClassName,
    tone,
    testId,
    zh: _zh,
}: {
    label: string
    value: string | number
    icon?: LucideIcon
    iconClassName?: string
    tone?: StatTileProps['tone']
    testId?: string
    zh: boolean
}) {
    return <StatTile label={label} value={String(value)} icon={Icon} tone={tone} testId={testId} />
}

function Panel({ children }: { children: ReactNode }) {
    return (
        <section className="space-y-3 rounded-xl border border-black/[0.07] bg-white p-4 shadow-sm">
            {children}
        </section>
    )
}

function SectionTitle({ icon: Icon, title }: { icon: LucideIcon; title: ReactNode }) {
    return (
        <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-md border border-black/[0.06] bg-neutral-50 text-neutral-600">
                <Icon className="h-3.5 w-3.5" />
            </span>
            <h2 className="text-sm font-semibold text-neutral-900">{title}</h2>
        </div>
    )
}

function EmptyInline({ children }: { children: ReactNode }) {
    return (
        <div className="rounded-lg border border-dashed border-black/[0.08] bg-neutral-50/70 px-4 py-5 text-sm text-neutral-500">
            {children}
        </div>
    )
}

function sessionTags(session: {
    strategy?: string
    task_type: string
    step_count: number
    total_duration_ms: number
    total_prompt_tokens: number
    total_completion_tokens: number
    total_tool_errors: number
    relay_sequence: number
    status: string
}, t: (key: string, vars?: Record<string, string | number>) => string): AssetCardTag[] {
    const tags: AssetCardTag[] = [
        { key: 'status', label: session.status, variant: 'category', value: session.status },
        { key: 'strategy', label: session.strategy || session.task_type, variant: 'neutral' },
        { key: 'steps', label: `${session.step_count} steps`, variant: 'neutral' },
        { key: 'duration', label: formatDuration(session.total_duration_ms), variant: 'neutral' },
        { key: 'tokens', label: `${formatTokens(session.total_prompt_tokens + session.total_completion_tokens)} tok`, variant: 'neutral' },
    ]
    if (session.total_tool_errors > 0) {
        tags.push({ key: 'errors', label: `${session.total_tool_errors} errors`, variant: 'category', value: 'failed' })
    }
    if (session.relay_sequence > 0) {
        tags.push({ key: 'relay', label: `${t('agent.obs.relaySequence')}${session.relay_sequence}`, variant: 'neutral' })
    }
    if (session.status === 'relayed') {
        tags.push({ key: 'relay-chain', label: t('agent.obs.relayChain'), variant: 'neutral' })
    }
    return tags
}
