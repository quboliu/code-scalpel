'use client'

import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import { Activity, AlertTriangle, ArrowUpRight, Bot, Cpu, Database, Gauge, HardDriveDownload, LineChart, TimerReset } from 'lucide-react'
import { api } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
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
            return 'bg-slate-100 text-slate-600'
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
            return 'bg-slate-100 text-slate-700'
    }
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
            <div className="flex flex-1 items-center justify-center py-12">
                <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary-600" />
            </div>
        )
    }

    if (error || !data) {
        return (
            <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm font-semibold text-red-700">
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
        <div className="app-page">
            <section className="app-hero-panel p-6 sm:p-7">
                <div className="app-page-header">
                    <div>
                        <p className="app-kicker">{t('observability.kicker')}</p>
                        <h1 className="app-title mt-2">{t('observability.title')}</h1>
                        <p className="app-subtitle mt-2 max-w-3xl">{t('observability.subtitle')}</p>
                    </div>
                    <div className="flex items-center gap-2 text-sm text-slate-500">
                        <span>{t('observability.lastUpdated', { date: formatDate(data.generated_at, locale) })}</span>
                        <Button variant="outline" size="sm" onClick={() => refetch()} isLoading={isFetching}>
                            {t('observability.refresh')}
                        </Button>
                    </div>
                </div>

                <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    {summaryCards.map((item) => (
                        <div key={item.label} className="app-stat-tile">
                            <div className="flex items-center justify-between gap-3">
                                <div>
                                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{item.label}</p>
                                    <p className="mt-3 text-3xl font-extrabold tracking-[-0.05em] text-slate-900">{item.value}</p>
                                </div>
                                <span className="inline-flex h-11 w-11 items-center justify-center rounded-[18px] bg-[var(--primary-soft)] text-[var(--primary-strong)]">
                                    <item.icon className="h-5 w-5" />
                                </span>
                            </div>
                        </div>
                    ))}
                </div>
            </section>

            <section className="mt-4 grid gap-4 xl:grid-cols-[1.15fr_0.85fr]">
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle>{t('observability.serviceHealth')}</CardTitle>
                    </CardHeader>
                    <CardContent className="grid gap-3 sm:grid-cols-2">
                        {data.services.map((service) => (
                            <div key={service.key} className="rounded-[24px] border border-[rgba(148,121,92,0.18)] bg-white/74 p-4">
                                <div className="flex items-center justify-between gap-2">
                                    <p className="text-sm font-bold text-slate-900">{service.name}</p>
                                    <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${serviceTone(service.status)}`}>
                                        {service.status}
                                    </span>
                                </div>
                                <p className="mt-3 text-sm leading-6 text-slate-600">{service.detail || t('common.notAvailable')}</p>
                                {service.url && (
                                    <a
                                        className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-primary-700 hover:text-primary-800"
                                        href={service.url}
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
                                href={link.url}
                                target="_blank"
                                rel="noreferrer"
                                className="rounded-[24px] border border-[rgba(148,121,92,0.18)] bg-[rgba(243,229,211,0.28)] p-4 transition hover:border-[rgba(157,99,40,0.26)] hover:bg-[rgba(243,229,211,0.42)]"
                            >
                                <div className="flex items-start justify-between gap-3">
                                    <div>
                                        <p className="text-sm font-bold text-slate-900">{link.label}</p>
                                        <p className="mt-2 text-sm leading-6 text-slate-600">{link.description}</p>
                                    </div>
                                    <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-400" />
                                </div>
                            </a>
                        ))}
                    </CardContent>
                </Card>
            </section>

            <section className="mt-4 grid gap-4 xl:grid-cols-[1.05fr_0.95fr]">
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="flex items-center gap-2">
                            <Bot className="h-4 w-4 text-[var(--primary)]" />
                            {t('observability.generation')}
                        </CardTitle>
                        <p className="text-sm text-slate-500">{t('observability.generationDescription')}</p>
                    </CardHeader>
                    <CardContent className="grid gap-4">
                        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                            {generationSummaryCards.map((item) => (
                                <div key={item.label} className="rounded-[24px] border border-[rgba(148,121,92,0.18)] bg-white/74 p-4">
                                    <div className="flex items-center justify-between gap-3">
                                        <div>
                                            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{item.label}</p>
                                            <p className="mt-3 text-3xl font-extrabold tracking-[-0.05em] text-slate-900">{item.value}</p>
                                        </div>
                                        <span className="inline-flex h-11 w-11 items-center justify-center rounded-[18px] bg-[var(--primary-soft)] text-[var(--primary-strong)]">
                                            <item.icon className="h-5 w-5" />
                                        </span>
                                    </div>
                                </div>
                            ))}
                        </div>

                        <div>
                            <p className="app-kicker">{t('observability.generationMetrics')}</p>
                            <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                                {data.generation.metrics.map((metric) => (
                                    <div key={metric.key} className="rounded-[24px] border border-[rgba(148,121,92,0.18)] bg-[rgba(243,229,211,0.24)] p-4">
                                        <div className="flex items-start justify-between gap-2">
                                            <div>
                                                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{metric.label}</p>
                                                <p className="mt-3 text-3xl font-extrabold tracking-[-0.05em] text-slate-900">
                                                    {metric.available ? metric.value.toFixed(metric.unit === 's' || metric.unit === 'req/s' ? 2 : 0) : '--'}
                                                </p>
                                                <p className="mt-1 text-xs text-slate-500">{metric.unit}</p>
                                            </div>
                                            <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${metric.available ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                                                {metric.available ? t('observability.available') : t('observability.unavailable')}
                                            </span>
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
                            <div className="rounded-[24px] border border-dashed border-slate-200 bg-slate-50 p-4 text-sm font-semibold text-slate-600">
                                {t('observability.noGenerationRuns')}
                            </div>
                        ) : (
                            data.generation.recent.map((run) => (
                                <Link key={run.id} href={`/projects/${run.project_id}/studio`}>
                                    <div className="rounded-[24px] border border-[rgba(148,121,92,0.18)] bg-white/74 p-4 transition hover:border-[rgba(157,99,40,0.26)]">
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="min-w-0">
                                                <p className="truncate text-sm font-bold text-slate-900">{run.project_name || run.project_id}</p>
                                                <p className="mt-1 font-mono text-xs text-slate-500">{run.id}</p>
                                            </div>
                                            <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${getStatusColor(run.status)}`}>{run.status}</span>
                                        </div>
                                        <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold text-slate-600">
                                            <span className="rounded-full bg-[rgba(243,229,211,0.32)] px-3 py-1.5">{t('observability.generationMode')}: {run.mode}</span>
                                            <span className="rounded-full bg-[rgba(243,229,211,0.32)] px-3 py-1.5">{t('observability.generationTarget')}: {run.target_kind}</span>
                                            <span className="rounded-full bg-[rgba(243,229,211,0.32)] px-3 py-1.5">{t('observability.generationArtifacts')}: {run.artifact_count}</span>
                                        </div>
                                        <div className="mt-3 grid gap-2 text-sm text-slate-600">
                                            <p><span className="font-semibold text-slate-800">{t('observability.generationTemplate')}:</span> {run.template_name || t('common.unknown')}</p>
                                            <p><span className="font-semibold text-slate-800">{t('observability.generationProvider')}:</span> {run.model_provider || t('common.unknown')}</p>
                                            <p><span className="font-semibold text-slate-800">{t('observability.generationModel')}:</span> {run.model_name || t('common.unknown')}</p>
                                        </div>
                                        <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-500">
                                            <span>{t('observability.createdAt', { date: formatDate(run.created_at, locale) })}</span>
                                            {run.completed_at && <span>{t('observability.completedAt', { date: formatDate(run.completed_at, locale) })}</span>}
                                        </div>
                                        {run.error_message && <p className="mt-3 text-sm text-red-700">{run.error_message}</p>}
                                    </div>
                                </Link>
                            ))
                        )}
                    </CardContent>
                </Card>
            </section>

            <section className="mt-4 grid gap-4 xl:grid-cols-[1.1fr_0.9fr]">
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle>{t('observability.metrics')}</CardTitle>
                    </CardHeader>
                    <CardContent className="grid gap-3 sm:grid-cols-2">
                        {data.metrics.map((metric) => (
                            <div key={metric.key} className="rounded-[24px] border border-[rgba(148,121,92,0.18)] bg-white/74 p-4">
                                <div className="flex items-start justify-between gap-2">
                                    <div>
                                        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{metric.label}</p>
                                        <p className="mt-3 text-3xl font-extrabold tracking-[-0.05em] text-slate-900">
                                            {metric.available ? metric.value.toFixed(metric.unit === 's' || metric.unit === 'req/s' ? 2 : 0) : '--'}
                                        </p>
                                        <p className="mt-1 text-xs text-slate-500">{metric.unit}</p>
                                    </div>
                                    <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${metric.available ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                                        {metric.available ? t('observability.available') : t('observability.unavailable')}
                                    </span>
                                </div>
                                {metric.query && (
                                    <p className="mt-4 overflow-hidden text-ellipsis whitespace-nowrap font-mono text-[11px] text-slate-500">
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
                            <p className="app-kicker">{t('observability.byStatus')}</p>
                            <div className="mt-3 grid gap-2">
                                {data.jobs.by_status.map((item) => (
                                    <div key={item.key} className="flex items-center justify-between rounded-[18px] bg-[rgba(243,229,211,0.24)] px-3 py-3 text-sm">
                                        <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${getStatusColor(item.key)}`}>{item.key}</span>
                                        <span className="font-bold text-slate-900">{item.count}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                        <div>
                            <p className="app-kicker">{t('observability.byLanguage')}</p>
                            <div className="mt-3 grid gap-2">
                                {data.jobs.by_language.map((item) => (
                                    <div key={item.key} className="flex items-center justify-between rounded-[18px] bg-[rgba(243,229,211,0.24)] px-3 py-3 text-sm">
                                        <span className="rounded-full bg-primary-100 px-3 py-1.5 text-xs font-semibold uppercase text-primary-800">{item.key}</span>
                                        <span className="font-bold text-slate-900">{item.count}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </section>

            <section className="mt-4">
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="flex items-center gap-2">
                            <Cpu className="h-4 w-4 text-[var(--primary)]" />
                            {t('observability.workerPools')}
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="grid gap-3 lg:grid-cols-3">
                        {data.worker_pools.map((pool) => (
                            <div key={pool.language} className="rounded-[24px] border border-[rgba(148,121,92,0.18)] bg-white/74 p-4">
                                <div className="flex items-center justify-between gap-3">
                                    <span className={`rounded-full px-3 py-1.5 text-xs font-semibold uppercase ${languageTone(pool.language)}`}>
                                        {pool.language}
                                    </span>
                                    <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${pool.available ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                                        {pool.available ? t('observability.available') : t('observability.unavailable')}
                                    </span>
                                </div>
                                <div className="mt-4 grid grid-cols-2 gap-3">
                                    <div className="rounded-[18px] bg-[rgba(243,229,211,0.26)] p-3">
                                        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{t('observability.workerPool.size')}</p>
                                        <p className="mt-2 text-2xl font-extrabold tracking-[-0.04em] text-slate-900">{pool.available ? pool.pool_size.toFixed(0) : '--'}</p>
                                    </div>
                                    <div className="rounded-[18px] bg-[rgba(243,229,211,0.26)] p-3">
                                        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{t('observability.workerPool.busy')}</p>
                                        <p className="mt-2 text-2xl font-extrabold tracking-[-0.04em] text-slate-900">{pool.available ? pool.busy.toFixed(0) : '--'}</p>
                                    </div>
                                    <div className="rounded-[18px] bg-[rgba(243,229,211,0.26)] p-3">
                                        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{t('observability.workerPool.target')}</p>
                                        <p className="mt-2 text-2xl font-extrabold tracking-[-0.04em] text-slate-900">{pool.available ? pool.target.toFixed(0) : '--'}</p>
                                    </div>
                                    <div className="rounded-[18px] bg-[rgba(243,229,211,0.26)] p-3">
                                        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{t('observability.workerPool.queueDepth')}</p>
                                        <p className="mt-2 text-2xl font-extrabold tracking-[-0.04em] text-slate-900">{pool.available ? pool.queue_depth.toFixed(0) : '--'}</p>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </CardContent>
                </Card>
            </section>

            <section className="mt-4 grid gap-4 xl:grid-cols-2">
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="flex items-center gap-2">
                            <AlertTriangle className="h-4 w-4 text-amber-600" />
                            {t('observability.stalledWatchlist')}
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="grid gap-3">
                        {data.jobs.stalled.length === 0 ? (
                            <div className="rounded-[24px] border border-dashed border-emerald-200 bg-emerald-50 p-4 text-sm font-semibold text-emerald-700">
                                {t('observability.noStalled')}
                            </div>
                        ) : (
                            data.jobs.stalled.map((job) => (
                                <Link key={job.id} href={`/projects/${job.project_id}`}>
                                    <div className="rounded-[24px] border border-amber-200 bg-amber-50 p-4 transition hover:border-amber-300">
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="min-w-0">
                                                <p className="truncate text-sm font-bold text-slate-900">{job.project_name || job.project_id}</p>
                                                <p className="mt-1 font-mono text-xs text-slate-500">{job.id}</p>
                                            </div>
                                            <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${getStatusColor(job.status)}`}>{job.status}</span>
                                        </div>
                                        <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold text-slate-600">
                                            <span className="rounded-full bg-white px-3 py-1.5">{job.language}</span>
                                            <span className="rounded-full bg-white px-3 py-1.5">{t('observability.progress')}: {job.progress}%</span>
                                            <span className="rounded-full bg-white px-3 py-1.5">{t('observability.attempts')}: {job.attempts}</span>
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
                            <LineChart className="h-4 w-4 text-[var(--primary)]" />
                            {t('observability.recentJobs')}
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="grid gap-3">
                        {data.jobs.recent.map((job) => (
                            <Link key={job.id} href={`/projects/${job.project_id}`}>
                                <div className="rounded-[24px] border border-[rgba(148,121,92,0.18)] bg-white/74 p-4 transition hover:border-[rgba(157,99,40,0.26)]">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <p className="truncate text-sm font-bold text-slate-900">{job.project_name || job.project_id}</p>
                                            <p className="mt-1 font-mono text-xs text-slate-500">{job.id}</p>
                                        </div>
                                        <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${getStatusColor(job.status)}`}>{job.status}</span>
                                    </div>
                                    <div className="mt-3 flex flex-wrap gap-2 text-xs font-semibold text-slate-600">
                                        <span className="rounded-full bg-[rgba(243,229,211,0.32)] px-3 py-1.5">{job.language}</span>
                                        <span className="rounded-full bg-[rgba(243,229,211,0.32)] px-3 py-1.5">{t('observability.progress')}: {job.progress}%</span>
                                    </div>
                                    <p className="mt-3 text-xs text-slate-500">
                                        {t('observability.createdAt', { date: formatDate(job.created_at, locale) })}
                                    </p>
                                </div>
                            </Link>
                        ))}
                    </CardContent>
                </Card>
            </section>

            <section className="mt-4 rounded-[28px] border border-[rgba(148,121,92,0.18)] bg-[rgba(243,229,211,0.28)] p-4">
                <div className="flex items-start gap-3">
                    <HardDriveDownload className="mt-0.5 h-4 w-4 text-slate-500" />
                    <div className="text-sm text-slate-600">
                        <p className="font-semibold text-slate-800">{t('observability.noteTitle')}</p>
                        <p className="mt-1 leading-7">{t('observability.noteBody')}</p>
                    </div>
                </div>
            </section>
        </div>
    )
}
