'use client'

import { useQuery } from '@tanstack/react-query'
import { ArrowUpRight, Cpu } from 'lucide-react'
import { api } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDate } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'
import type { ObservabilityLink, ObservabilityMetric, ObservabilityServiceStatus } from '@/lib/api'

type Translate = (key: string, vars?: Record<string, string | number>) => string

const quickLinkKeys: Record<string, string> = {
    Prometheus: 'prometheus',
    Grafana: 'grafana',
    'Neo4j Browser': 'neo4jBrowser',
    'MinIO Console': 'minioConsole',
}

const detailFallbackKeys: Record<string, string> = {
    'Current request served by API server': 'api.up',
    'Business database reachable': 'postgres.up',
    'Graph database reachable': 'neo4j.up',
    'Bucket reachable': 'minio.up',
    'Bucket missing': 'minio.degraded',
    'Metrics backend ready': 'prometheus.up',
    'Generation executor ready': 'generation_worker.up',
    'Client disabled': 'clientDisabled',
    'URL not configured': 'urlNotConfigured',
}

function translateOrFallback(t: Translate, key: string, fallback: string): string {
    const translated = t(key)
    return translated === key ? fallback : translated
}

function serviceName(service: ObservabilityServiceStatus, t: Translate): string {
    return translateOrFallback(t, `observability.service.${service.key}`, service.name)
}

function serviceStatus(status: string, t: Translate): string {
    return translateOrFallback(t, `observability.status.${status}`, status)
}

function serviceDetail(service: ObservabilityServiceStatus, t: Translate): string {
    if (!service.detail) {
        return t('common.notAvailable')
    }

    const statusKey = `observability.serviceDetail.${service.key}.${service.status}`
    const statusDetail = t(statusKey)
    if (statusDetail !== statusKey) {
        return statusDetail
    }

    const fallbackKey = detailFallbackKeys[service.detail]
    if (fallbackKey) {
        return translateOrFallback(t, `observability.serviceDetail.${fallbackKey}`, service.detail)
    }

    return service.detail
}

function quickLinkLabel(link: ObservabilityLink, t: Translate): string {
    const key = quickLinkKeys[link.label]
    return key ? translateOrFallback(t, `observability.link.${key}.label`, link.label) : link.label
}

function quickLinkDescription(link: ObservabilityLink, t: Translate): string {
    const key = quickLinkKeys[link.label]
    return key ? translateOrFallback(t, `observability.link.${key}.description`, link.description) : link.description
}

function metricLabel(metric: ObservabilityMetric, t: Translate): string {
    return translateOrFallback(t, `observability.metric.${metric.key}`, metric.label)
}

function metricUnit(unit: string, t: Translate): string {
    return translateOrFallback(t, `observability.unit.${unit}`, unit)
}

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

export default function TasksServicesPage() {
    const { t, locale } = useI18n()

    const { data, isLoading, error, refetch, isFetching } = useQuery({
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

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-end gap-3 text-sm text-muted-foreground">
                <span>{t('observability.lastUpdated', { date: formatDate(data.generated_at, locale) })}</span>
                <Button variant="outline" size="sm" onClick={() => refetch()} isLoading={isFetching}>
                    {t('observability.refresh')}
                </Button>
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
                                    <p className="text-sm font-semibold text-foreground">{serviceName(service, t)}</p>
                                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${serviceTone(service.status)}`}>
                                        {serviceStatus(service.status, t)}
                                    </span>
                                </div>
                                <p className="mt-2 text-sm text-muted-foreground">{serviceDetail(service, t)}</p>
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
                                        <p className="text-sm font-semibold text-foreground">{quickLinkLabel(link, t)}</p>
                                        <p className="mt-1 text-sm text-muted-foreground">{quickLinkDescription(link, t)}</p>
                                    </div>
                                    <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                                </div>
                            </a>
                        ))}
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

            <Card>
                <CardHeader className="pb-3">
                    <CardTitle>{t('observability.metrics')}</CardTitle>
                </CardHeader>
                <CardContent className="grid gap-3 sm:grid-cols-2">
                    {data.metrics.map((metric) => (
                        <div key={metric.key} className="rounded-lg border border-border bg-card p-4">
                            <div className="flex items-start justify-between gap-2">
                                <div>
                                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{metricLabel(metric, t)}</p>
                                    <p className="mt-2 text-2xl font-bold text-foreground">
                                        {metric.available ? metric.value.toFixed(metric.unit === 's' || metric.unit === 'req/s' ? 2 : 0) : '--'}
                                    </p>
                                    <p className="mt-1 text-xs text-muted-foreground">{metricUnit(metric.unit, t)}</p>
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
        </div>
    )
}
