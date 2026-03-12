'use client'

import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import { FolderOpen, Globe, Lock, Plus, Search } from 'lucide-react'
import { api, type Project } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDate } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'

export default function ProjectsPage() {
    const { t, locale } = useI18n()
    const [query, setQuery] = useState('')

    const { data, isLoading, error } = useQuery({
        queryKey: ['projects'],
        queryFn: () => api.projects.list(),
    })

    const projects = data?.projects || []

    const filteredProjects = useMemo(() => {
        if (!query.trim()) return projects
        const lower = query.toLowerCase()
        return projects.filter((project) =>
            [project.name, project.description || '', project.language || '']
                .join(' ')
                .toLowerCase()
                .includes(lower)
        )
    }, [projects, query])

    const stats = useMemo(() => {
        const total = projects.length
        const publicCount = projects.filter((item) => item.visibility === 'public').length
        const privateCount = total - publicCount
        const languageSet = new Set(projects.map((item) => item.language).filter(Boolean))
        return {
            total,
            publicCount,
            privateCount,
            languages: languageSet.size,
        }
    }, [projects])

    if (isLoading) {
        return (
            <div className="space-y-6">
                <div className="flex items-center justify-between">
                    <div className="space-y-2">
                        <Skeleton className="h-8 w-48" />
                        <Skeleton className="h-4 w-72" />
                    </div>
                    <Skeleton className="h-10 w-32" />
                </div>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    {Array.from({ length: 4 }).map((_, i) => (
                        <Skeleton key={i} className="h-20" />
                    ))}
                </div>
                <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
                    {Array.from({ length: 3 }).map((_, i) => (
                        <Skeleton key={i} className="h-40" />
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
            <div className="flex items-start justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-foreground">{t('projects.title')}</h1>
                    <p className="mt-1 text-sm text-muted-foreground">{t('projects.subtitle')}</p>
                </div>
                <Link href="/projects/new">
                    <Button>
                        <Plus className="mr-1.5 h-4 w-4" />
                        {t('layout.newProject')}
                    </Button>
                </Link>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {[
                    { label: t('projects.stats.total'), value: stats.total },
                    { label: t('projects.stats.private'), value: stats.privateCount },
                    { label: t('projects.stats.public'), value: stats.publicCount },
                    { label: t('projects.stats.languages'), value: stats.languages },
                ].map((item) => (
                    <Card key={item.label}>
                        <CardContent className="p-4">
                            <p className="text-xs font-medium text-muted-foreground">{item.label}</p>
                            <p className="mt-1 text-2xl font-bold text-foreground">{item.value}</p>
                        </CardContent>
                    </Card>
                ))}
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

            {filteredProjects.length === 0 ? (
                <Card className="border-dashed">
                    <CardContent className="flex flex-col items-center justify-center py-12">
                        <FolderOpen className="h-10 w-10 text-muted-foreground" />
                        <h2 className="mt-3 text-lg font-semibold text-foreground">{t('projects.emptyMatched')}</h2>
                        <p className="mt-1 text-sm text-muted-foreground">
                            {projects.length === 0 ? t('projects.emptyCreate') : t('projects.emptyAdjust')}
                        </p>
                        {projects.length === 0 && (
                            <Link href="/projects/new" className="mt-4">
                                <Button>
                                    <Plus className="mr-1.5 h-4 w-4" />
                                    {t('projects.createProject')}
                                </Button>
                            </Link>
                        )}
                    </CardContent>
                </Card>
            ) : (
                <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
                    {filteredProjects.map((project: Project) => (
                        <Link key={project.id} href={`/projects/${project.id}`}>
                            <Card className="h-full transition-colors hover:bg-accent/50">
                                <CardContent className="p-4">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate text-base font-semibold text-foreground">{project.name}</p>
                                            <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                                                {project.description || t('common.noDescription')}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                                        <Badge variant="outline">
                                            {project.visibility === 'private' ? (
                                                <Lock className="mr-1 h-3 w-3" />
                                            ) : (
                                                <Globe className="mr-1 h-3 w-3" />
                                            )}
                                            {project.visibility === 'private' ? t('newProject.private') : t('newProject.public')}
                                        </Badge>
                                        <Badge variant="secondary">
                                            {project.language || t('common.notAvailable')}
                                        </Badge>
                                    </div>

                                    <p className="mt-3 text-xs text-muted-foreground">
                                        {t('projects.updated', { date: formatDate(project.updated_at, locale) })}
                                    </p>
                                </CardContent>
                            </Card>
                        </Link>
                    ))}
                </div>
            )}
        </div>
    )
}
