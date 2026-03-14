'use client'

import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { Activity, Bot, Database, Gauge, TimerReset } from 'lucide-react'
import { api } from '@/lib/api'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useI18n } from '@/lib/i18n'

export default function TasksOverviewPage() {
    const { t } = useI18n()

    const { data, isLoading, error } = useQuery({
        queryKey: ['observability-overview'],
        queryFn: () => api.observability.get(),
        refetchInterval: 5000,
    })

    if (isLoading) {
        return (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {Array.from({ length: 8 }).map((_, i) => (
                    <Skeleton key={i} className="h-24" />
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

    const cards = [
        { label: t('observability.summary.projects'), value: data.summary.projects_total, icon: Database },
        { label: t('observability.summary.jobs'), value: data.summary.jobs_total, icon: Activity },
        { label: t('observability.summary.processing'), value: data.summary.processing_jobs, icon: Gauge },
        { label: t('observability.summary.stalled'), value: data.summary.stalled_jobs, icon: TimerReset },
        { label: t('observability.summary.generationRuns'), value: data.generation.summary.runs_total, icon: Bot },
        { label: t('observability.summary.generationActive'), value: data.generation.summary.active_runs, icon: Activity },
        { label: t('observability.summary.generationPending'), value: data.generation.summary.pending_runs, icon: Gauge },
        { label: t('observability.summary.generationArtifacts'), value: data.generation.summary.artifacts_total, icon: Bot },
    ]

    const quickLinks = [
        { href: '/tasks/jobs', label: t('layout.tasksJobs'), desc: t('tasks.jobsDesc') },
        { href: '/tasks/generation', label: t('layout.tasksGeneration'), desc: t('tasks.generationDesc') },
        { href: '/tasks/services', label: t('layout.tasksServices'), desc: t('tasks.servicesDesc') },
    ]

    return (
        <div className="space-y-6">
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {cards.map((item) => (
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

            <div className="grid gap-4 md:grid-cols-3">
                {quickLinks.map((link) => (
                    <Link key={link.href} href={link.href}>
                        <Card className="h-full transition hover:border-primary/30 hover:shadow-md">
                            <CardContent className="p-5">
                                <p className="text-base font-semibold text-foreground">{link.label}</p>
                                <p className="mt-1 text-sm text-muted-foreground">{link.desc}</p>
                            </CardContent>
                        </Card>
                    </Link>
                ))}
            </div>
        </div>
    )
}
