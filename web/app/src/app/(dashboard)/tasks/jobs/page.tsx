'use client'

import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { AlertTriangle, LineChart } from 'lucide-react'
import { api } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDate, getStatusColor } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'

export default function TasksJobsPage() {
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

    return (
        <div className="space-y-6">
            <div className="grid gap-6 xl:grid-cols-2">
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
                                <Link key={job.id} href={`/codesets/${job.project_id}`}>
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
            </div>

            <Card>
                <CardHeader className="pb-3">
                    <CardTitle className="flex items-center gap-2">
                        <LineChart className="h-4 w-4 text-primary" />
                        {t('observability.recentJobs')}
                    </CardTitle>
                </CardHeader>
                <CardContent className="grid gap-3">
                    {data.jobs.recent.map((job) => (
                        <Link key={job.id} href={`/codesets/${job.project_id}`}>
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
    )
}
