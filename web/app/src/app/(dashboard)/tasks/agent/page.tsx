'use client'

import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { Bot, Wrench, Zap, GitBranch, Brain, Layers, ArrowRightLeft } from 'lucide-react'
import { api } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDate, getStatusColor } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'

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
    const { t, locale } = useI18n()

    const { data, isLoading, error } = useQuery({
        queryKey: ['observability-agent'],
        queryFn: () => api.observability.getAgent(),
        refetchInterval: 5000,
    })

    if (isLoading) {
        return (
            <div className="space-y-4">
                {Array.from({ length: 4 }).map((_, i) => (
                    <Skeleton key={i} className="h-40" />
                ))}
            </div>
        )
    }

    if (error || !data) {
        return (
            <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-6 text-sm font-medium text-destructive">
                {t('observability.loadError')}
            </div>
        )
    }

    const { summary } = data

    const summaryCards = [
        { label: t('agent.obs.sessionsTotal'), value: summary.sessions_total },
        { label: t('agent.obs.successRate'), value: `${(summary.success_rate * 100).toFixed(1)}%` },
        { label: t('agent.obs.avgDuration'), value: formatDuration(summary.avg_duration_ms) },
        { label: t('agent.obs.avgSteps'), value: summary.avg_step_count.toFixed(1) },
        { label: t('agent.obs.totalTokens'), value: formatTokens(summary.total_prompt_tokens + summary.total_completion_tokens) },
    ]

    return (
        <div className="space-y-6">
            {/* Summary cards */}
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
                {summaryCards.map((item) => (
                    <Card key={item.label}>
                        <CardContent className="p-4">
                            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{item.label}</p>
                            <p className="mt-2 text-2xl font-bold text-foreground">{item.value}</p>
                        </CardContent>
                    </Card>
                ))}
            </div>

            {/* Tool call statistics */}
            <Card>
                <CardHeader className="pb-3">
                    <CardTitle className="flex items-center gap-2">
                        <Wrench className="h-4 w-4 text-primary" />
                        {t('agent.obs.toolStats')}
                    </CardTitle>
                </CardHeader>
                <CardContent>
                    {data.tool_stats.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-border bg-muted/50 p-4 text-sm font-medium text-muted-foreground">
                            {t('agent.obs.noToolStats')}
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="border-b text-left text-xs font-medium uppercase tracking-wide text-muted-foreground">
                                        <th className="pb-2 pr-4">{t('agent.obs.toolName')}</th>
                                        <th className="pb-2 pr-4 text-right">{t('agent.obs.callCount')}</th>
                                        <th className="pb-2 pr-4 text-right">{t('agent.obs.avgDurationMs')}</th>
                                        <th className="pb-2 pr-4 text-right">{t('agent.obs.errorCount')}</th>
                                        <th className="pb-2 text-right">{t('agent.obs.errorRate')}</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {data.tool_stats.map((tool) => (
                                        <tr key={tool.tool_name} className="border-b border-border/50 last:border-0">
                                            <td className="py-2.5 pr-4">
                                                <span className="font-mono text-sm font-medium">{tool.tool_name}</span>
                                            </td>
                                            <td className="py-2.5 pr-4 text-right font-semibold">{tool.call_count}</td>
                                            <td className="py-2.5 pr-4 text-right text-muted-foreground">{formatDuration(tool.avg_duration_ms)}</td>
                                            <td className="py-2.5 pr-4 text-right">
                                                <span className={tool.error_count > 0 ? 'font-semibold text-destructive' : 'text-muted-foreground'}>
                                                    {tool.error_count}
                                                </span>
                                            </td>
                                            <td className="py-2.5 text-right">
                                                <span className={tool.error_rate > 0.05 ? 'font-semibold text-destructive' : 'text-muted-foreground'}>
                                                    {(tool.error_rate * 100).toFixed(1)}%
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </CardContent>
            </Card>

            <div className="grid gap-6 xl:grid-cols-2">
                {/* Token consumption */}
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="flex items-center gap-2">
                            <Zap className="h-4 w-4 text-primary" />
                            {t('agent.obs.tokenConsumption')}
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="grid gap-3">
                        <div className="rounded-lg bg-muted/50 p-4">
                            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('agent.obs.promptTokens')}</p>
                            <p className="mt-2 text-2xl font-bold text-foreground">{formatTokens(summary.total_prompt_tokens)}</p>
                        </div>
                        <div className="rounded-lg bg-muted/50 p-4">
                            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('agent.obs.completionTokens')}</p>
                            <p className="mt-2 text-2xl font-bold text-foreground">{formatTokens(summary.total_completion_tokens)}</p>
                        </div>
                    </CardContent>
                </Card>

                {/* Common workflows */}
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="flex items-center gap-2">
                            <GitBranch className="h-4 w-4 text-primary" />
                            {t('agent.obs.workflows')}
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="grid gap-2">
                        {data.workflows.length === 0 ? (
                            <div className="rounded-lg border border-dashed border-border bg-muted/50 p-4 text-sm font-medium text-muted-foreground">
                                {t('agent.obs.noWorkflows')}
                            </div>
                        ) : (
                            data.workflows.map((wf, i) => (
                                <div key={i} className="flex items-center justify-between rounded-lg border border-border bg-card p-3">
                                    <div className="flex flex-wrap items-center gap-1">
                                        {wf.sequence.map((tool, j) => (
                                            <span key={j} className="flex items-center gap-1">
                                                <span className="rounded bg-primary/10 px-1.5 py-0.5 font-mono text-xs font-medium text-primary">
                                                    {tool}
                                                </span>
                                                {j < wf.sequence.length - 1 && (
                                                    <span className="text-xs text-muted-foreground">→</span>
                                                )}
                                            </span>
                                        ))}
                                    </div>
                                    <Badge variant="secondary" className="ml-2 shrink-0">{wf.count}×</Badge>
                                </div>
                            ))
                        )}
                    </CardContent>
                </Card>
            </div>

            {/* Recent sessions */}
            <Card>
                <CardHeader className="pb-3">
                    <CardTitle className="flex items-center gap-2">
                        <Bot className="h-4 w-4 text-primary" />
                        {t('agent.obs.recentSessions')}
                    </CardTitle>
                </CardHeader>
                <CardContent className="grid gap-3">
                    {data.recent.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-border bg-muted/50 p-4 text-sm font-medium text-muted-foreground">
                            {t('agent.obs.noSessions')}
                        </div>
                    ) : (
                        data.recent.map((session) => (
                            <Link key={session.id} href={`/codesets/${session.project_id}/agent`}>
                                <div className="rounded-lg border border-border bg-card p-4 transition hover:border-primary/30">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <p className="truncate text-sm font-semibold text-foreground">
                                                {session.project_name || session.project_id}
                                            </p>
                                            <p className="mt-1 font-mono text-xs text-muted-foreground">{session.id.slice(0, 8)}</p>
                                        </div>
                                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${getStatusColor(session.status)}`}>
                                            {session.status}
                                        </span>
                                    </div>
                                    <div className="mt-3 flex flex-wrap gap-1.5">
                                        <Badge variant="secondary">{session.strategy || session.task_type}</Badge>
                                        <Badge variant="secondary">{session.step_count} steps</Badge>
                                        <Badge variant="secondary">{formatDuration(session.total_duration_ms)}</Badge>
                                        <Badge variant="secondary">{formatTokens(session.total_prompt_tokens + session.total_completion_tokens)} tok</Badge>
                                        {session.total_tool_errors > 0 && (
                                            <Badge variant="destructive">{session.total_tool_errors} errors</Badge>
                                        )}
                                        {session.relay_sequence > 0 && (
                                            <Badge variant="outline" className="border-violet-300 text-violet-700">
                                                <ArrowRightLeft className="mr-1 h-3 w-3" />
                                                {t('agent.obs.relaySequence')}{session.relay_sequence}
                                            </Badge>
                                        )}
                                        {session.status === 'relayed' && (
                                            <Badge variant="outline" className="border-violet-300 text-violet-700">
                                                <Layers className="mr-1 h-3 w-3" />
                                                {t('agent.obs.relayChain')}
                                            </Badge>
                                        )}
                                    </div>
                                    <p className="mt-3 text-xs text-muted-foreground">
                                        {t('observability.createdAt', { date: formatDate(session.created_at, locale) })}
                                    </p>
                                    {session.error_message && (
                                        <p className="mt-2 text-sm text-destructive">{session.error_message}</p>
                                    )}
                                </div>
                            </Link>
                        ))
                    )}
                </CardContent>
            </Card>
        </div>
    )
}
