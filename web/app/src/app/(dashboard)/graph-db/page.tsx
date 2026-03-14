'use client'

import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import { Database, Search } from 'lucide-react'
import { api, type Project } from '@/lib/api'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { useI18n } from '@/lib/i18n'

export default function GraphDbPage() {
    const { t } = useI18n()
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
                    {Array.from({ length: 6 }).map((_, i) => (
                        <Skeleton key={i} className="h-32" />
                    ))}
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
        <div className="space-y-6">
            <div>
                <h1 className="text-2xl font-semibold tracking-tight text-foreground">{t('layout.graphDb')}</h1>
                <p className="mt-1 text-sm text-muted-foreground">{t('graphDb.subtitle')}</p>
            </div>

            <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                    type="text"
                    className="flex h-10 w-full rounded-md border border-input bg-background pl-9 pr-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    placeholder={t('projects.searchPlaceholder')}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                />
            </div>

            {filtered.length === 0 ? (
                <Card className="border-dashed">
                    <CardContent className="flex flex-col items-center justify-center py-12">
                        <Database className="h-10 w-10 text-muted-foreground" />
                        <h2 className="mt-3 text-lg font-semibold text-foreground">{t('graphDb.emptyTitle')}</h2>
                        <p className="mt-1 text-sm text-muted-foreground">{t('graphDb.emptyDescription')}</p>
                    </CardContent>
                </Card>
            ) : (
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {filtered.map((project: Project) => (
                        <Link key={project.id} href={`/graph-db/${project.id}`}>
                            <Card className="h-full transition-colors hover:border-primary/30 hover:shadow-md">
                                <CardContent className="p-5">
                                    <div className="flex items-start gap-3">
                                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10">
                                            <Database className="h-5 w-5 text-primary" />
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate text-base font-semibold text-foreground">{project.name}</p>
                                            <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                                                {project.description || t('common.noDescription')}
                                            </p>
                                        </div>
                                    </div>
                                    <div className="mt-3 flex flex-wrap gap-1.5">
                                        <Badge variant="secondary">{project.language || t('common.notAvailable')}</Badge>
                                    </div>
                                </CardContent>
                            </Card>
                        </Link>
                    ))}
                </div>
            )}
        </div>
    )
}
