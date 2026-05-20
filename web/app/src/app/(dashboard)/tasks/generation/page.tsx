'use client'

import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { Bot } from 'lucide-react'
import { api } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDate, getStatusColor } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'

export default function TasksGenerationPage() {
    const { t, locale } = useI18n()

    const { data, isLoading, error } = useQuery({
        queryKey: ['observability-overview'],
        queryFn: () => api.observability.get(),
        refetchInterval: 5000,
    })

    if (isLoading) {
        return (
            <div className="space-y-4">
                {Array.from({ length: 3 }).map((_, i) => (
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

    const summaryCards = [
        { label: t('observability.summary.generationRuns'), value: data.generation.summary.runs_total },
        { label: t('observability.summary.generationActive'), value: data.generation.summary.active_runs },
        { label: t('observability.summary.generationPending'), value: data.generation.summary.pending_runs },
        { label: t('observability.summary.generationArtifacts'), value: data.generation.summary.artifacts_total },
    ]

    return (
        <div className="space-y-6">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {summaryCards.map((item) => (
                    <Card key={item.label}>
                        <CardContent className="p-4">
                            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{item.label}</p>
                            <p className="mt-2 text-2xl font-bold text-foreground">{item.value}</p>
                        </CardContent>
                    </Card>
                ))}
            </div>

            <Card>
                <CardHeader className="pb-3">
                    <CardTitle className="flex items-center gap-2">
                        <Bot className="h-4 w-4 text-primary" />
                        {t('observability.generationMetrics')}
                    </CardTitle>
                </CardHeader>
                <CardContent className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {data.generation.metrics.map((metric) => (
                        <div key={metric.key} className="rounded-lg border border-border bg-muted/30 p-4">
                            <div className="flex items-start justify-between gap-2">
                                <div>
                                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{metric.label}</p>
                                    <p className="mt-2 text-2xl font-bold text-foreground">
                                        {metric.available ? metric.value.toFixed(metric.unit === 's' || metric.unit === 'req/s' ? 2 : 0) : '--'}
                                    </p>
                                    <p className="mt-1 text-xs text-muted-foreground">{metric.unit}</p>
                                </div>
                                <Badge variant={metric.available ? 'success' : 'secondary'}>
                                    {metric.available ? t('observability.available') : t('observability.unavailable')}
                                </Badge>
                            </div>
                        </div>
                    ))}
                </CardContent>
            </Card>

            <Card>
                <CardHeader className="pb-3">
                    <CardTitle>{t('observability.recentGenerationRuns')}</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-3">
                    {data.generation.recent.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-border bg-muted/50 p-4 text-sm font-medium text-muted-foreground">
                            {t('observability.noGenerationRuns')}
                        </div>
                    ) : (
                        data.generation.recent.map((run) => (
                            <Link key={run.id} href={`/codesets/${run.project_id}/studio/runs/${run.id}`}>
                                <div className="rounded-lg border border-border bg-card p-4 transition hover:border-primary/30">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <p className="truncate text-sm font-semibold text-foreground">{run.project_name || run.project_id}</p>
                                            <p className="mt-1 font-mono text-xs text-muted-foreground">{run.id}</p>
                                        </div>
                                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${getStatusColor(run.status)}`}>{run.status}</span>
                                    </div>
                                    <div className="mt-3 flex flex-wrap gap-1.5">
                                        <Badge variant="secondary">{t('observability.generationMode')}: {run.mode}</Badge>
                                        <Badge variant="secondary">{t('observability.generationTarget')}: {run.target_kind}</Badge>
                                        <Badge variant="secondary">{t('observability.generationArtifacts')}: {run.artifact_count}</Badge>
                                    </div>
                                    <div className="mt-3 grid gap-1.5 text-sm text-muted-foreground">
                                        <p><span className="font-medium text-foreground">{t('observability.generationTemplate')}:</span> {run.template_name || t('common.unknown')}</p>
                                        <p><span className="font-medium text-foreground">{t('observability.generationProvider')}:</span> {run.model_provider || t('common.unknown')}</p>
                                        <p><span className="font-medium text-foreground">{t('observability.generationModel')}:</span> {run.model_name || t('common.unknown')}</p>
                                    </div>
                                    <div className="mt-3 flex flex-wrap gap-3 text-xs text-muted-foreground">
                                        <span>{t('observability.createdAt', { date: formatDate(run.created_at, locale) })}</span>
                                        {run.completed_at && <span>{t('observability.completedAt', { date: formatDate(run.completed_at, locale) })}</span>}
                                    </div>
                                    {run.error_message && <p className="mt-3 text-sm text-destructive">{run.error_message}</p>}
                                </div>
                            </Link>
                        ))
                    )}
                </CardContent>
            </Card>
        </div>
    )
}
