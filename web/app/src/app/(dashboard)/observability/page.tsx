'use client'

import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import { Activity, AlertTriangle, ArrowUpRight, Bot, Cpu, Database, Gauge, HardDriveDownload, LineChart, TimerReset } from 'lucide-react'
import { api } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDate, getStatusColor } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'

function serviceTone(status: string): string {
    switch (status) {
        case 'up':
            return 'bg-emerald-100 text-emerald-700'
        case 'degraded':
            return 'bg-amber-100 text-amber-700'
        case 'down':
            return 'bg-red-100 text-red-700'
        default:
            return 'bg-muted text-muted-foreground'
    }
}

function languageTone(language: string): string {
    switch (language) {
        case 'go':
            return 'bg-cyan-100 text-cyan-800'
        case 'java':
            return 'bg-orange-100 text-orange-800'
        case 'rust':
            return 'bg-stone-200 text-stone-800'
        default:
            return 'bg-muted text-muted-foreground'
    }
}

function buildServiceUrl(port: number, path?: string): string {
    const hostname = typeof window !== 'undefined' ? window.location.hostname : 'localhost'
    const base = `http://${hostname}:${port}`
    return path ? `${base}${path}` : base
}

export default function ObservabilityPage() {
    const { t, locale } = useI18n()

    const { data, isLoading, error, refetch, isFetching } = useQuery({
        queryKey: ['observability-overview'],
        queryFn: () => api.observability.get(),
        refetchInterval: 5000,
    })

    if (isLoading) {
        return (
            <div className="space-y-4 p-6">
                <Skeleton className="h-8 w-48" />
                <Skeleton className="h-4 w-96" />
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    {Array.from({ length: 4 }).map((_, i) => (
                        <Skeleton key={i} className="h-24" />
                    ))}
                </div>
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
        { label: t('observability.summary.projects'), value: data.summary.projects_total, icon: Database },
        { label: t('observability.summary.jobs'), value: data.summary.jobs_total, icon: Activity },
        { label: t('observability.summary.processing'), value: data.summary.processing_jobs, icon: Gauge },
        { label: t('observability.summary.stalled'), value: data.summary.stalled_jobs, icon: TimerReset },
    ]
    const generationSummaryCards = [
        { label: t('observability.summary.generationRuns'), value: data.generation.summary.runs_total, icon: Bot },
        { label: t('observability.summary.generationActive'), value: data.generation.summary.active_runs, icon: Activity },
        { label: t('observability.summary.generationPending'), value: data.generation.summary.pending_runs, icon: Gauge },
        { label: t('observability.summary.generationArtifacts'), value: data.generation.summary.artifacts_total, icon: LineChart },
    ]

    return (
        <div className="space-y-6 p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                    <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t('observability.title')}</h1>
                    <p className="mt-1 text-sm text-muted-foreground">{t('observability.subtitle')}</p>
                </div>
                <div className="flex items-center gap-3 text-sm text-muted-foreground">
                    <span>{t('observability.lastUpdated', { date: formatDate(data.generated_at, locale) })}</span>
                    <Button variant="outline" size="sm" onClick={() => refetch()} isLoading={isFetching}>
                        {t('observability.refresh')}
                    </Button>
                </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {summaryCards.map((item) => (
                    <Card key={item.label}>
                        <CardContent className="p-4">
                            <div className="flex items-center justify-between gap-3">
                                <div>
                                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{item.label}</p>
                                    <p className="mt-2 text-2xl font-bold text-foreground">{item.value}</p>
                                </div>
                                <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                                    <item.icon className="h-5 w-5" />
                                </span>
                            </div>
                        </CardContent>
                    </Card>
                ))}
            </div>

            <div className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle>{t('observability.serviceHealth')}</CardTitle>
                    </CardHeader>
                    <CardContent className="grid gap-3 sm:grid-cols-2">
                        {data.services.map((service) => (
                            <div key={service.key} className="rounded-lg border border-border bg-card p-4">
                                <div className="flex items-center justify-between gap-2">
                                    <p className="text-sm font-semibold text-foreground">{service.name}</p>
                                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${serviceTone(service.status)}`}>
                                        {service.status}
                                    </span>
                                </div>
                                <p className="mt-2 text-sm text-muted-foreground">{service.detail || t('common.notAvailable')}</p>
                                {!!service.port && (
                                    <a
                                        className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                                        href={buildServiceUrl(service.port)}
                                        target="_blank"
                                        rel="noreferrer"
                                    >
                                        {t('observability.openService')}
                                        <ArrowUpRight className="h-3.5 w-3.5" />
                                    </a>
                                )}
                            </div>
                        ))}
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle>{t('observability.quickLinks')}</CardTitle>
                    </CardHeader>
                    <CardContent className="grid gap-3">
                        {data.links.map((link) => (
                            <a
                                key={link.label}
                                href={buildServiceUrl(link.port, link.path)}
                                target="_blank"
                                rel="noreferrer"
                                className="rounded-lg border border-border bg-muted/30 p-4 transition hover:border-primary/30 hover:bg-accent"
                            >
                                <div className="flex items-start justify-between gap-3">
                                    <div>
                                        <p className="text-sm font-semibold text-foreground">{link.label}</p>
                                        <p className="mt-1 text-sm text-muted-foreground">{link.description}</p>
                                    </div>
                                    <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                                </div>
                            </a>
                        ))}
                    </CardContent>
                </Card>
            </div>

            <div className="grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="flex items-center gap-2">
                            <Bot className="h-4 w-4 text-primary" />
                            {t('observability.generation')}
                        </CardTitle>
                        <p className="text-sm text-muted-foreground">{t('observability.generationDescription')}</p>
                    </CardHeader>
                    <CardContent className="grid gap-4">
                        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                            {generationSummaryCards.map((item) => (
                                <div key={item.label} className="rounded-lg border border-border bg-card p-4">
                                    <div className="flex items-center justify-between gap-3">
                                        <div>
                                            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{item.label}</p>
                                            <p className="mt-2 text-2xl font-bold text-foreground">{item.value}</p>
                                        </div>
                                        <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                                            <item.icon className="h-5 w-5" />
                                        </span>
                                    </div>
                                </div>
                            ))}
                        </div>

                        <div>
                            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('observability.generationMetrics')}</p>
                            <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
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
                            </div>
                        </div>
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
                                <Link key={run.id} href={`/projects/${run.project_id}/studio`}>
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

            <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle>{t('observability.metrics')}</CardTitle>
                    </CardHeader>
                    <CardContent className="grid gap-3 sm:grid-cols-2">
                        {data.metrics.map((metric) => (
                            <div key={metric.key} className="rounded-lg border border-border bg-card p-4">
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
                                {metric.query && (
                                    <p className="mt-3 overflow-hidden text-ellipsis whitespace-nowrap font-mono text-[11px] text-muted-foreground">
                                        {metric.query}
                                    </p>
                                )}
                            </div>
                        ))}
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle>{t('observability.distribution')}</CardTitle>
                    </CardHeader>
                    <CardContent className="grid gap-4">
                        <div>
                            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('observability.byStatus')}</p>
                            <div className="mt-3 grid gap-2">
                                {data.jobs.by_status.map((item) => (
                                    <div key={item.key} className="flex items-center justify-between rounded-md bg-muted/50 px-3 py-2.5 text-sm">
                                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${getStatusColor(item.key)}`}>{item.key}</span>
                                        <span className="font-semibold text-foreground">{item.count}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                        <div>
                            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('observability.byLanguage')}</p>
                            <div className="mt-3 grid gap-2">
                                {data.jobs.by_language.map((item) => (
                                    <div key={item.key} className="flex items-center justify-between rounded-md bg-muted/50 px-3 py-2.5 text-sm">
                                        <Badge variant="secondary" className="uppercase">{item.key}</Badge>
                                        <span className="font-semibold text-foreground">{item.count}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </div>

            <Card>
                <CardHeader className="pb-3">
                    <CardTitle className="flex items-center gap-2">
                        <Cpu className="h-4 w-4 text-primary" />
                        {t('observability.workerPools')}
                    </CardTitle>
                </CardHeader>
                <CardContent className="grid gap-3 lg:grid-cols-3">
                    {data.worker_pools.map((pool) => (
                        <div key={pool.language} className="rounded-lg border border-border bg-card p-4">
                            <div className="flex items-center justify-between gap-3">
                                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold uppercase ${languageTone(pool.language)}`}>
                                    {pool.language}
                                </span>
                                <Badge variant={pool.available ? 'success' : 'secondary'}>
                                    {pool.available ? t('observability.available') : t('observability.unavailable')}
                                </Badge>
                            </div>
                            <div className="mt-4 grid grid-cols-2 gap-3">
                                <div className="rounded-md bg-muted/50 p-3">
                                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('observability.workerPool.size')}</p>
                                    <p className="mt-1 text-xl font-bold text-foreground">{pool.available ? pool.pool_size.toFixed(0) : '--'}</p>
                                </div>
                                <div className="rounded-md bg-muted/50 p-3">
                                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('observability.workerPool.busy')}</p>
                                    <p className="mt-1 text-xl font-bold text-foreground">{pool.available ? pool.busy.toFixed(0) : '--'}</p>
                                </div>
                                <div className="rounded-md bg-muted/50 p-3">
                                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('observability.workerPool.target')}</p>
                                    <p className="mt-1 text-xl font-bold text-foreground">{pool.available ? pool.target.toFixed(0) : '--'}</p>
                                </div>
                                <div className="rounded-md bg-muted/50 p-3">
                                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t('observability.workerPool.queueDepth')}</p>
                                    <p className="mt-1 text-xl font-bold text-foreground">{pool.available ? pool.queue_depth.toFixed(0) : '--'}</p>
                                </div>
                            </div>
                        </div>
                    ))}
                </CardContent>
            </Card>

            <div className="grid gap-6 xl:grid-cols-2">
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="flex items-center gap-2">
                            <AlertTriangle className="h-4 w-4 text-amber-600" />
                            {t('observability.stalledWatchlist')}
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="grid gap-3">
                        {data.jobs.stalled.length === 0 ? (
                            <div className="rounded-lg border border-dashed border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-700">
                                {t('observability.noStalled')}
                            </div>
                        ) : (
                            data.jobs.stalled.map((job) => (
                                <Link key={job.id} href={`/projects/${job.project_id}`}>
                                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 transition hover:border-amber-300">
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="min-w-0">
                                                <p className="truncate text-sm font-semibold text-foreground">{job.project_name || job.project_id}</p>
                                                <p className="mt-1 font-mono text-xs text-muted-foreground">{job.id}</p>
                                            </div>
                                            <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${getStatusColor(job.status)}`}>{job.status}</span>
                                        </div>
                                        <div className="mt-3 flex flex-wrap gap-1.5">
                                            <Badge variant="outline">{job.language}</Badge>
                                            <Badge variant="outline">{t('observability.progress')}: {job.progress}%</Badge>
                                            <Badge variant="outline">{t('observability.attempts')}: {job.attempts}</Badge>
                                        </div>
                                        {job.error_message && <p className="mt-3 text-sm text-amber-800">{job.error_message}</p>}
                                    </div>
                                </Link>
                            ))
                        )}
                    </CardContent>
                </Card>

                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="flex items-center gap-2">
                            <LineChart className="h-4 w-4 text-primary" />
                            {t('observability.recentJobs')}
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="grid gap-3">
                        {data.jobs.recent.map((job) => (
                            <Link key={job.id} href={`/projects/${job.project_id}`}>
                                <div className="rounded-lg border border-border bg-card p-4 transition hover:border-primary/30">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <p className="truncate text-sm font-semibold text-foreground">{job.project_name || job.project_id}</p>
                                            <p className="mt-1 font-mono text-xs text-muted-foreground">{job.id}</p>
                                        </div>
                                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${getStatusColor(job.status)}`}>{job.status}</span>
                                    </div>
                                    <div className="mt-3 flex flex-wrap gap-1.5">
                                        <Badge variant="secondary">{job.language}</Badge>
                                        <Badge variant="secondary">{t('observability.progress')}: {job.progress}%</Badge>
                                    </div>
                                    <p className="mt-3 text-xs text-muted-foreground">
                                        {t('observability.createdAt', { date: formatDate(job.created_at, locale) })}
                                    </p>
                                </div>
                            </Link>
                        ))}
                    </CardContent>
                </Card>
            </div>

            <Card className="bg-muted/30">
                <CardContent className="p-4">
                    <div className="flex items-start gap-3">
                        <HardDriveDownload className="mt-0.5 h-4 w-4 text-muted-foreground" />
                        <div className="text-sm">
                            <p className="font-medium text-foreground">{t('observability.noteTitle')}</p>
                            <p className="mt-1 text-muted-foreground">{t('observability.noteBody')}</p>
                        </div>
                    </div>
                </CardContent>
            </Card>
        </div>
    )
}
