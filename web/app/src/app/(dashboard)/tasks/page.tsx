'use client'

import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import { Activity, Bot, Cpu, Gauge, Library } from 'lucide-react'
import { api } from '@/lib/api'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useI18n } from '@/lib/i18n'

export default function TasksOverviewPage() {
    const { t } = useI18n()

    const { data, isLoading, error } = useQuery({
        queryKey: ['observability-summary'],
        queryFn: () => api.observability.getSummary(),
        refetchInterval: 5000,
    })

    if (isLoading) {
        return (
            <div className="space-y-6">
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                    {Array.from({ length: 4 }).map((_, i) => (
                        <Skeleton key={i} className="h-32" />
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

    const sections = [
        {
            href: '/tasks/jobs',
            title: t('layout.tasksJobs'),
            desc: t('tasks.jobsDesc'),
            icon: Activity,
            items: [
                { label: t('observability.summary.jobs'), value: data.jobs.total },
                { label: t('observability.summary.processing'), value: data.jobs.processing },
                { label: t('observability.summary.stalled'), value: data.jobs.stalled },
            ],
        },
        {
            href: '/tasks/generation',
            title: t('layout.tasksGeneration'),
            desc: t('tasks.generationDesc'),
            icon: Bot,
            items: [
                { label: t('observability.summary.generationRuns'), value: data.generation.total },
                { label: t('observability.summary.generationActive'), value: data.generation.active },
                { label: t('observability.summary.generationArtifacts'), value: data.generation.artifacts },
            ],
        },
        {
            href: '/tasks/agent',
            title: t('layout.tasksAgent'),
            desc: t('tasks.agentDesc'),
            icon: Gauge,
            items: [
                { label: t('agent.obs.sessionsTotal'), value: data.agent.total },
                { label: t('agent.obs.successRate'), value: `${(data.agent.success_rate * 100).toFixed(0)}%` },
                { label: t('agent.obs.totalTokens'), value: data.agent.total_tokens.toLocaleString() },
            ],
        },
        {
            href: '/tasks/profile-cards',
            title: localeLabel(t('layout.tasksProfileCards'), 'Profile Cards'),
            desc: localeLabel(t('tasks.profileCardsDesc'), 'Track generated profile-card jobs, stale attempts, and recovery state.'),
            icon: Library,
            items: [
                { label: 'Total', value: data.profile_cards.total },
                { label: 'Processing', value: data.profile_cards.processing },
                { label: 'Stale', value: data.profile_cards.stale, tone: data.profile_cards.stale > 0 ? 'text-amber-600' : 'text-foreground' },
            ],
        },
        {
            href: '/tasks/services',
            title: t('layout.tasksServices'),
            desc: t('tasks.servicesDesc'),
            icon: Cpu,
            items: data.services.map((svc) => ({
                label: svc.name,
                value: svc.status,
                tone: svc.status === 'up' ? 'text-emerald-600' : svc.status === 'down' ? 'text-red-600' : 'text-amber-600',
            })),
        },
    ]

    return (
        <div className="grid gap-4 md:grid-cols-2">
            {sections.map((section) => (
                <Link key={section.href} href={section.href}>
                    <Card className="h-full transition hover:border-primary/30 hover:shadow-md">
                        <CardHeader className="pb-2">
                            <CardTitle className="flex items-center gap-2 text-base">
                                <section.icon className="h-4 w-4 text-primary" />
                                {section.title}
                            </CardTitle>
                            <p className="text-xs text-muted-foreground">{section.desc}</p>
                        </CardHeader>
                        <CardContent>
                            <div className="grid grid-cols-3 gap-3">
                                {section.items.map((item) => (
                                    <div key={item.label} className="rounded-md bg-muted/50 p-2.5">
                                        <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">{item.label}</p>
                                        <p className={`mt-1 text-lg font-bold ${'tone' in item ? item.tone : 'text-foreground'}`}>
                                            {item.value}
                                        </p>
                                    </div>
                                ))}
                            </div>
                        </CardContent>
                    </Card>
                </Link>
            ))}
        </div>
    )
}

function localeLabel(value: string, fallback: string) {
    return value.startsWith('layout.') || value.startsWith('tasks.') ? fallback : value
}
