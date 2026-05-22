'use client'

import Link from 'next/link'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, Clock, Library, RotateCcw, Square, WandSparkles, type LucideIcon } from 'lucide-react'
import { api, type ObservedProfileCardJob } from '@/lib/api'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDate, getStatusColor } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'

function formatAge(seconds: number) {
    if (seconds < 60) return `${seconds}s`
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m`
    return `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`
}

export default function TasksProfileCardsPage() {
    const { locale } = useI18n()
    const queryClient = useQueryClient()
    const { data, isLoading, error } = useQuery({
        queryKey: ['observability-profile-cards'],
        queryFn: () => api.observability.getProfileCards({ limit: 50 }),
        refetchInterval: 5000,
    })

    const cancelMutation = useMutation({
        mutationFn: (job: ObservedProfileCardJob) => api.space.cancelProfileCard(job.project_id, job.id),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['observability-profile-cards'] })
            queryClient.invalidateQueries({ queryKey: ['observability-summary'] })
        },
    })

    if (isLoading) {
        return (
            <div className="space-y-4">
                <div className="grid gap-3 md:grid-cols-4">
                    {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24" />)}
                </div>
                <Skeleton className="h-64" />
            </div>
        )
    }

    if (error || !data) {
        return (
            <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-6 text-sm font-medium text-destructive">
                Failed to load Profile Card tasks.
            </div>
        )
    }

    const cards = [
        { label: 'Total', value: data.summary.jobs_total },
        { label: 'Processing', value: data.summary.processing },
        { label: 'Stale', value: data.summary.stale, tone: data.summary.stale > 0 ? 'text-amber-600' : 'text-foreground' },
        { label: 'Failed', value: data.summary.failed, tone: data.summary.failed > 0 ? 'text-red-600' : 'text-foreground' },
    ]

    return (
        <div className="space-y-6">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {cards.map((item) => (
                    <Card key={item.label}>
                        <CardContent className="p-4">
                            <p className="text-xs font-medium uppercase text-muted-foreground">{item.label}</p>
                            <p className={`mt-2 text-2xl font-bold ${item.tone || 'text-foreground'}`}>{item.value}</p>
                        </CardContent>
                    </Card>
                ))}
            </div>

            <JobSection
                title="Active Profile Card Jobs"
                icon={WandSparkles}
                jobs={data.active}
                locale={locale}
                empty="No active Profile Card generation jobs."
                onCancel={(job) => cancelMutation.mutate(job)}
                cancelling={cancelMutation.isPending}
            />

            <JobSection
                title="Stale Watchlist"
                icon={AlertTriangle}
                jobs={data.stale}
                locale={locale}
                empty="No stale Profile Card jobs."
                onCancel={(job) => cancelMutation.mutate(job)}
                cancelling={cancelMutation.isPending}
            />

            <JobSection
                title="Recent Profile Card Jobs"
                icon={Library}
                jobs={data.recent}
                locale={locale}
                empty="No Profile Card jobs yet."
                onCancel={(job) => cancelMutation.mutate(job)}
                cancelling={cancelMutation.isPending}
            />
        </div>
    )
}

function JobSection({
    title,
    icon: Icon,
    jobs,
    locale,
    empty,
    onCancel,
    cancelling,
}: {
    title: string
    icon: LucideIcon
    jobs: ObservedProfileCardJob[]
    locale: 'en' | 'zh'
    empty: string
    onCancel: (job: ObservedProfileCardJob) => void
    cancelling: boolean
}) {
    return (
        <Card>
            <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                    <Icon className="h-4 w-4 text-primary" />
                    {title}
                </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3">
                {jobs.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-border bg-muted/50 p-4 text-sm text-muted-foreground">
                        {empty}
                    </div>
                ) : jobs.map((job) => (
                    <ProfileCardJobRow
                        key={job.id}
                        job={job}
                        locale={locale}
                        onCancel={() => onCancel(job)}
                        cancelling={cancelling}
                    />
                ))}
            </CardContent>
        </Card>
    )
}

function ProfileCardJobRow({
    job,
    locale,
    onCancel,
    cancelling,
}: {
    job: ObservedProfileCardJob
    locale: 'en' | 'zh'
    onCancel: () => void
    cancelling: boolean
}) {
    const active = job.status === 'pending' || job.status === 'processing'
    return (
        <div className="rounded-lg border border-border bg-card p-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                        <Link href={`/codesets/${job.project_id}`} className="truncate text-sm font-semibold text-foreground hover:text-primary">
                            {job.project_name || job.project_id}
                        </Link>
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${getStatusColor(job.status)}`}>
                            {job.status}
                        </span>
                        {job.is_stale && <Badge className="bg-amber-100 text-amber-700">stale</Badge>}
                        <Badge variant="outline">{job.locale || 'unknown'}</Badge>
                        <Badge variant="secondary">{job.trigger_kind || 'unknown'}</Badge>
                        <Badge variant="secondary">{job.last_phase || 'unknown'}</Badge>
                    </div>
                    <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            age {formatAge(job.age_seconds)}
                        </span>
                        <span>attempt {job.attempts}</span>
                        <span>job {job.id.slice(0, 8)}</span>
                        {job.session_id && <span>session {job.session_id.slice(0, 8)}</span>}
                        <span>{formatDate(job.created_at, locale)}</span>
                    </div>
                    {job.last_error && (
                        <p className="max-w-3xl truncate text-sm text-destructive">{job.last_error}</p>
                    )}
                </div>
                <div className="flex shrink-0 gap-2">
                    <Button asChild variant="outline" size="sm" className="gap-1.5">
                        <Link href={`/codesets/${job.project_id}`}>
                            <RotateCcw className="h-3.5 w-3.5" />
                            Open
                        </Link>
                    </Button>
                    {active && (
                        <Button variant="outline" size="sm" onClick={onCancel} disabled={cancelling} className="gap-1.5 text-destructive">
                            <Square className="h-3.5 w-3.5" />
                            Stop
                        </Button>
                    )}
                </div>
            </div>
        </div>
    )
}
