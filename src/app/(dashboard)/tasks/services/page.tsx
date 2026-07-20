'use client'

import { StatTile } from '@/components/viz/StatTile'
import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Activity, AlertTriangle, ArrowUpRight, Cpu, Gauge, RefreshCw, Server, type LucideIcon } from 'lucide-react'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { AssetGrid } from '@/components/hf/AssetGrid'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { PageHeader } from '@/components/hf/PageHeader'
import { TaskDataHealthNotice } from '@/components/tasks/task-data-health-notice'
import { cn, formatDate } from '@/lib/utils'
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
            return 'bg-rose-100 text-rose-700'
        case 'down':
            return 'bg-red-100 text-red-700'
        default:
            return 'bg-neutral-100 text-neutral-600'
    }
}

function languageTone(language: string): string {
    switch (language) {
        case 'go':
            return 'bg-cyan-100 text-cyan-800'
        case 'java':
            return 'bg-rose-100 text-rose-800'
        case 'rust':
            return 'bg-stone-200 text-stone-800'
        default:
            return 'bg-neutral-100 text-neutral-600'
    }
}

function buildServiceUrl(port: number, path?: string): string {
    const hostname = typeof window !== 'undefined' ? window.location.hostname : 'localhost'
    const base = `http://${hostname}:${port}`
    return path ? `${base}${path}` : base
}

export default function TasksServicesPage() {
    const { t, locale } = useI18n()
    const zh = locale === 'zh'

    const { data, isLoading, error, refetch, isFetching, dataUpdatedAt } = useQuery({
        queryKey: ['observability-overview'],
        queryFn: () => api.observability.get(),
        // observability 端点共享后端限流桶（0.2 req/s + burst 6，按用户）：
        // 5s 轮询单页即打满预算、零余量，焦点切回/多标签页必吃 429 —— 统一 15s。
        refetchInterval: 15000,
    })

    const pageHeader = (
        <PageHeader
            title={t('layout.tasksServices')}
            count={data ? `${data.services.length} ${zh ? '个服务' : data.services.length === 1 ? 'service' : 'services'}` : undefined}
            description={t('tasks.servicesDesc')}
            action={
                <div className="flex flex-wrap items-center justify-end gap-2">
                    {data?.generated_at && (
                        <span className="text-xs text-neutral-500">
                            {t('observability.lastUpdated', { date: formatDate(data.generated_at, locale) })}
                        </span>
                    )}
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
                {Array.from({ length: 3 }).map((_, i) => (
                    <CardSkeleton key={i} className="h-40" />
                ))}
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

    return (
        <div className="space-y-5">
            {pageHeader}

            {error ? (
                <TaskDataHealthNotice variant="stale" testId="services-data-stale">
                    <p>{t('tasks.dataHealth.refreshFailedAt', { date: formatDate(new Date(dataUpdatedAt).toISOString(), locale) })}</p>
                </TaskDataHealthNotice>
            ) : null}

            <div className="grid gap-4 xl:grid-cols-[1.15fr_0.85fr]">
                <Panel title={t('observability.serviceHealth')} icon={Server}>
                    <AssetGrid className="sm:grid-cols-2 lg:grid-cols-2">
                        {data.services.map((service) => (
                            <article
                                key={service.key}
                                className="flex h-full flex-col justify-between rounded-xl border border-gray-200 bg-white p-4 shadow-[0_1px_2px_rgb(16,24,40,0.04)]"
                            >
                                <div>
                                    <div className="flex items-center justify-between gap-2">
                                        <div className="flex min-w-0 items-center gap-2">
                                            <span
                                                className={cn(
                                                    'h-2 w-2 flex-none rounded-full',
                                                    service.status === 'up' ? 'bg-emerald-500' : service.status === 'down' ? 'bg-red-500' : 'bg-rose-400',
                                                )}
                                            />
                                            <h3 className="truncate text-sm font-semibold text-gray-950">{serviceName(service, t)}</h3>
                                        </div>
                                        <span className={cn('rounded-full px-2 py-0.5 text-[10.5px] font-semibold', serviceTone(service.status))}>
                                            {serviceStatus(service.status, t)}
                                        </span>
                                    </div>
                                    <p className="mt-1.5 line-clamp-2 text-xs leading-5 text-gray-500">{serviceDetail(service, t)}</p>
                                </div>
                                <div className="mt-3 border-t border-gray-100 pt-2.5">
                                    {service.port ? (
                                        <a
                                            className="inline-flex items-center gap-1 text-[11px] font-medium text-gray-600 transition-colors hover:text-gray-950"
                                            href={buildServiceUrl(service.port)}
                                            target="_blank"
                                            rel="noreferrer"
                                        >
                                            {t('observability.openService')}
                                            <ArrowUpRight className="h-3.5 w-3.5" />
                                        </a>
                                    ) : (
                                        <span className="text-[11px] text-gray-400">{zh ? '内部服务' : 'Internal service'}</span>
                                    )}
                                </div>
                            </article>
                        ))}
                    </AssetGrid>
                </Panel>

                <Panel title={t('observability.quickLinks')} icon={ArrowUpRight}>
                    <div className="grid gap-3">
                        {data.links.map((link) => (
                            <a
                                key={link.label}
                                href={buildServiceUrl(link.port, link.path)}
                                target="_blank"
                                rel="noreferrer"
                                className="group block rounded-xl border border-gray-200 bg-white p-4 shadow-[0_1px_2px_rgb(16,24,40,0.04)] outline-none transition hover:border-gray-300 hover:shadow-md focus-visible:ring-2 focus-visible:ring-black/[0.12]"
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <h3 className="truncate text-sm font-semibold text-gray-950">{quickLinkLabel(link, t)}</h3>
                                    <span className="flex-none rounded-md bg-gray-100 px-1.5 py-0.5 font-mono text-[10.5px] text-gray-500">:{link.port}</span>
                                </div>
                                <p className="mt-1.5 line-clamp-2 text-xs leading-5 text-gray-500">{quickLinkDescription(link, t)}</p>
                                <div className="mt-3 inline-flex items-center gap-1 border-t border-gray-100 pt-2.5 text-[11px] font-medium text-gray-600 transition-colors group-hover:text-gray-950">
                                    {t('observability.openService')}
                                    <ArrowUpRight className="h-3 w-3 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                                </div>
                            </a>
                        ))}
                    </div>
                </Panel>
            </div>

            <Panel title={t('observability.workerPools')} icon={Cpu}>
                <AssetGrid className="lg:grid-cols-3">
                    {data.worker_pools.map((pool) => (
                        <article key={pool.language} className="rounded-xl border border-black/[0.07] bg-white p-4 shadow-sm">
                            <div className="flex items-center justify-between gap-3">
                                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold uppercase ${languageTone(pool.language)}`}>
                                    {pool.language}
                                </span>
                                <Availability available={pool.available} t={t} />
                            </div>
                            <div className="mt-4 grid grid-cols-2 gap-2">
                                <PoolMetric label={t('observability.workerPool.size')} value={pool.available ? pool.pool_size.toFixed(0) : '--'} />
                                <PoolMetric label={t('observability.workerPool.busy')} value={pool.available ? pool.busy.toFixed(0) : '--'} />
                                <PoolMetric label={t('observability.workerPool.target')} value={pool.available ? pool.target.toFixed(0) : '--'} />
                                <PoolMetric label={t('observability.workerPool.queueDepth')} value={pool.available ? pool.queue_depth.toFixed(0) : '--'} />
                            </div>
                        </article>
                    ))}
                </AssetGrid>
            </Panel>

            <Panel title={t('observability.metrics')} icon={Gauge}>
                <AssetGrid className="sm:grid-cols-2 xl:grid-cols-3">
                    {data.metrics.map((metric) => (
                        <StatTile
                            key={metric.key}
                            icon={Activity}
                            label={metricLabel(metric, t)}
                            value={
                                metric.available
                                    ? `${metric.value.toFixed(metric.unit === 's' || metric.unit === 'req/s' ? 2 : 0)} ${metricUnit(metric.unit, t)}`
                                    : '--'
                            }
                            hint={metric.query || (metric.available ? undefined : t('observability.unavailable'))}
                        />
                    ))}
                </AssetGrid>
            </Panel>
        </div>
    )
}

function Panel({ title, icon: Icon, children }: { title: ReactNode; icon: LucideIcon; children: ReactNode }) {
    return (
        <section className="space-y-3 rounded-xl border border-black/[0.07] bg-white p-4 shadow-sm">
            <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-md border border-black/[0.06] bg-neutral-50 text-neutral-600">
                    <Icon className="h-3.5 w-3.5" />
                </span>
                <h2 className="text-sm font-semibold text-neutral-900">{title}</h2>
            </div>
            {children}
        </section>
    )
}

function Availability({ available, t }: { available: boolean; t: Translate }) {
    return (
        <span
            className={cn(
                'inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold',
                available ? 'bg-emerald-100 text-emerald-700' : 'bg-neutral-100 text-neutral-600',
            )}
        >
            {available ? t('observability.available') : t('observability.unavailable')}
        </span>
    )
}

function PoolMetric({ label, value }: { label: string; value: string }) {
    return <StatTile label={label} value={value} />
}
