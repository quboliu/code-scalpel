'use client'

import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import { Database, GitBranch, Search } from 'lucide-react'
import { api, type Project } from '@/lib/api'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { useI18n } from '@/lib/i18n'
import { formatDate } from '@/lib/utils'

export default function GraphDbPage() {
    const { t, locale } = useI18n()
    const [query, setQuery] = useState('')

    const { data, isLoading, error } = useQuery({
        queryKey: ['projects'],
        queryFn: () => api.projects.list(),
    })

    const projects = data?.projects || []

    const filtered = useMemo(() => {
        if (!query.trim()) return projects
        const lower = query.toLowerCase()
        return projects.filter((p) =>
            [p.name, p.description || '', p.language || ''].join(' ').toLowerCase().includes(lower)
        )
    }, [projects, query])

    if (isLoading) {
        return (
            <div className="space-y-6">
                <Skeleton className="h-8 w-64" />
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-32" />)}
                </div>
            </div>
        )
    }

    if (error) {
        return (
            <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-sm font-medium text-destructive">
                {t('projects.failedToLoad')}
            </div>
        )
    }

    return (
        <div className="space-y-5">
            {/* Header */}
            <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-foreground text-background">
                    <Database className="h-5 w-5" />
                </div>
                <div>
                    <h1 className="text-xl font-semibold tracking-tight text-foreground">{t('layout.graphDb')}</h1>
                    <p className="text-sm text-muted-foreground">{t('graphDb.subtitle')}</p>
                </div>
            </div>

            {/* Search */}
            <div className="relative max-w-md">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                    type="text"
                    className="h-9 w-full rounded-lg border border-input bg-background pl-9 pr-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-1 focus-visible:ring-ring"
                    placeholder={t('projects.searchPlaceholder')}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                />
            </div>

            {/* Grid */}
            {filtered.length === 0 ? (
                <div className="rounded-xl border border-dashed p-12 text-center">
                    <Database className="mx-auto h-10 w-10 text-muted-foreground" />
                    <h2 className="mt-3 text-base font-semibold text-foreground">{t('graphDb.emptyTitle')}</h2>
                    <p className="mt-1 text-sm text-muted-foreground">{t('graphDb.emptyDescription')}</p>
                </div>
            ) : (
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                    {filtered.map((project: Project) => (
                        <Link key={project.id} href={`/graph-db/${project.id}`}>
                            <div className="group flex items-start gap-3.5 rounded-xl border p-4 transition-all hover:bg-muted/50 hover:shadow-sm">
                                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-foreground/[0.06]">
                                    <GitBranch className="h-4 w-4 text-foreground" />
                                </div>
                                <div className="min-w-0 flex-1">
                                    <p className="text-sm font-medium text-foreground group-hover:text-foreground">{project.name}</p>
                                    <p className="mt-0.5 text-xs text-muted-foreground line-clamp-1">
                                        {project.description || t('common.noDescription')}
                                    </p>
                                    <div className="mt-2 flex items-center gap-2">
                                        <Badge variant="secondary" className="text-[10px]">{project.language || '—'}</Badge>
                                        <span className="text-[10px] text-muted-foreground">{formatDate(project.updated_at, locale)}</span>
                                    </div>
                                </div>
                            </div>
                        </Link>
                    ))}
                </div>
            )}
        </div>
    )
}
