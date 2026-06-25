'use client'

import type { ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Activity, AlertTriangle, ArrowUpRight, Cpu, Gauge, RefreshCw, Server, type LucideIcon } from 'lucide-react'
import { api } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { AssetCard } from '@/components/hf/AssetCard'
import { AssetGrid } from '@/components/hf/AssetGrid'
import { CardSkeleton } from '@/components/hf/CardSkeleton'
import { EmptyState } from '@/components/hf/EmptyState'
import { PageHeader } from '@/components/hf/PageHeader'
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

    const { data, isLoading, error, refetch, isFetching } = useQuery({
        queryKey: ['observability-overview'],
        queryFn: () => api.observability.get(),
        refetchInterval: 5000,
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

    if (error || !data) {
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

            <div className="grid gap-4 xl:grid-cols-[1.15fr_0.85fr]">
                <Panel title={t('observability.serviceHealth')} icon={Server}>
                    <AssetGrid className="sm:grid-cols-2 lg:grid-cols-2">
                        {data.services.map((service) => (
                            <AssetCard
                                key={service.key}
                                title={serviceName(service, t)}
                                titleText={serviceName(service, t)}
                                description={serviceDetail(service, t)}
                                typeLabel={t('observability.serviceHealth')}
                                typeIcon={<Server className="h-3.5 w-3.5" />}
                                typeIconClassName={service.status === 'up' ? 'border-emerald-100 bg-emerald-50 text-emerald-700' : service.status === 'down' ? 'border-red-100 bg-red-50 text-red-700' : 'border-rose-100 bg-rose-50 text-rose-700'}
                                updatedLabel={serviceStatus(service.status, t)}
                                tags={[{ key: 'status', label: serviceStatus(service.status, t), variant: 'neutral', className: serviceTone(service.status) }]}
                                footer={
                                    service.port ? (
                                        <a
                                            className="inline-flex items-center gap-1 text-[11px] font-medium text-neutral-700 hover:text-neutral-950 hover:underline"
                                            href={buildServiceUrl(service.port)}
                                            target="_blank"
                                            rel="noreferrer"
                                        >
                                            {t('observability.openService')}
                                            <ArrowUpRight className="h-3.5 w-3.5" />
                                        </a>
                                    ) : (
                                        <span>{t('common.notAvailable')}</span>
                                    )
                                }
                            />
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
                                className="block rounded-xl outline-none transition focus-visible:ring-2 focus-visible:ring-black/[0.12]"
                            >
                                <AssetCard
                                    title={quickLinkLabel(link, t)}
                                    titleText={quickLinkLabel(link, t)}
                                    description={quickLinkDescription(link, t)}
                                    typeLabel={t('observability.quickLinks')}
                                    typeIcon={<ArrowUpRight className="h-3.5 w-3.5" />}
                                    typeIconClassName="border-violet-100 bg-violet-50 text-violet-700"
                                    updatedLabel={`:${link.port}`}
                                    footerItems={[
                                        {
                                            key: 'open',
                                            icon: <ArrowUpRight className="h-3 w-3" />,
                                            label: t('observability.openService'),
                                        },
                                    ]}
                                />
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
                        <AssetCard
                            key={metric.key}
                            title={
                                <span className="text-2xl font-bold tabular-nums text-neutral-950">
                                    {metric.available ? metric.value.toFixed(metric.unit === 's' || metric.unit === 'req/s' ? 2 : 0) : '--'}
                                </span>
                            }
                            titleText={metric.available ? String(metric.value) : '--'}
                            description={metricUnit(metric.unit, t)}
                            typeLabel={metricLabel(metric, t)}
                            typeIcon={<Activity className="h-3.5 w-3.5" />}
                            typeIconClassName={metric.available ? 'border-cyan-100 bg-cyan-50 text-cyan-700' : 'border-black/[0.06] bg-neutral-50 text-neutral-500'}
                            updatedLabel={metric.available ? t('observability.available') : t('observability.unavailable')}
                            tags={[{ key: 'availability', label: metric.available ? t('observability.available') : t('observability.unavailable'), variant: 'neutral' }]}
                            footer={
                                metric.query ? (
                                    <code className="block min-w-0 truncate font-mono text-[11px] text-neutral-500" title={metric.query}>
                                        {metric.query}
                                    </code>
                                ) : undefined
                            }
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
    return (
        <div className="rounded-lg border border-black/[0.06] bg-neutral-50/70 p-3">
            <p className="truncate text-[11px] font-semibold uppercase tracking-wide text-neutral-500" title={label}>{label}</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-neutral-950">{value}</p>
        </div>
    )
}
