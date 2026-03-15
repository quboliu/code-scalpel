'use client'

import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import { FolderOpen, Globe, Lock, Plus, Search } from 'lucide-react'
import { api, type Project } from '@/lib/api'
import { Button } from '@/components/ui/button'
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
                    <Skeleton className="h-9 w-48" />
                    <Skeleton className="h-9 w-32" />
                </div>
                <Skeleton className="h-10 w-full rounded-full" />
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                    {Array.from({ length: 6 }).map((_, i) => (
                        <Skeleton key={i} className="h-[168px] rounded-xl" />
                    ))}
                </div>
            </div>
        )
    }

    if (error) {
        return (
            <div className="rounded-xl border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm font-medium text-destructive">
                {t('projects.failedToLoad')}
            </div>
        )
    }

    return (
        <div className="space-y-5">
            {/* Header */}
            <div className="flex items-center justify-between">
                <div className="flex items-baseline gap-4">
                    <h1 className="text-[28px] font-extrabold tracking-tight text-foreground">
                        {t('projects.title')}
                    </h1>
                    <span className="hidden text-sm text-muted-foreground sm:inline">
                        {t('projects.subtitle')}
                    </span>
                </div>
                <Link href="/codesets/new">
                    <Button size="sm" className="gap-1.5 rounded-lg text-[13px] font-semibold shadow-sm">
                        <Plus className="h-3.5 w-3.5" />
                        {t('layout.newProject')}
                    </Button>
                </Link>
            </div>

            {/* Stats bar + Search */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
                {/* Inline stats */}
                <div className="flex items-center gap-3 text-[13px]">
                    {[
                        { label: t('projects.stats.total'), value: stats.total },
                        { label: t('projects.stats.private'), value: stats.privateCount },
                        { label: t('projects.stats.public'), value: stats.publicCount },
                        { label: t('projects.stats.languages'), value: stats.languages },
                    ].map((item, i) => (
                        <span key={item.label} className="flex items-center gap-1.5">
                            {i > 0 && <span className="text-border">·</span>}
                            <span className="font-bold text-foreground">{item.value}</span>
                            <span className="text-muted-foreground">{item.label}</span>
                        </span>
                    ))}
                </div>

                {/* Search */}
                <div className="relative flex-1 sm:max-w-sm sm:ml-auto">
                    <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground/60" />
                    <input
                        type="text"
                        className="flex h-9 w-full rounded-full border border-input bg-muted/40 pl-9 pr-4 text-[13px] text-foreground placeholder:text-muted-foreground/60 focus:bg-background focus:outline-none focus:ring-2 focus:ring-ring/30 focus:border-ring/40 transition-colors"
                        placeholder={t('projects.searchPlaceholder')}
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                    />
                </div>
            </div>

            {/* Divider */}
            <div className="border-t border-border/60" />

            {/* Grid */}
            {filteredProjects.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border/80 bg-muted/20 py-16">
                    <FolderOpen className="h-10 w-10 text-muted-foreground/40" />
                    <h2 className="mt-4 text-base font-semibold text-foreground">
                        {t('projects.emptyMatched')}
                    </h2>
                    <p className="mt-1 text-sm text-muted-foreground">
                        {projects.length === 0 ? t('projects.emptyCreate') : t('projects.emptyAdjust')}
                    </p>
                    {projects.length === 0 && (
                        <Link href="/codesets/new" className="mt-5">
                            <Button size="sm" className="gap-1.5 rounded-lg">
                                <Plus className="h-3.5 w-3.5" />
                                {t('projects.createProject')}
                            </Button>
                        </Link>
                    )}
                </div>
            ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {filteredProjects.map((project: Project) => (
                        <Link key={project.id} href={`/codesets/${project.id}`}>
                            <div className="group flex h-full flex-col rounded-xl border border-border/70 bg-card p-4 shadow-[0_1px_3px_rgba(0,0,0,0.04)] transition-all duration-200 hover:border-border hover:shadow-[0_4px_12px_rgba(0,0,0,0.08)] hover:-translate-y-0.5">
                                {/* Title + visibility */}
                                <div className="flex items-start justify-between gap-2">
                                    <h3 className="truncate text-[15px] font-semibold text-foreground group-hover:text-primary">
                                        {project.name}
                                    </h3>
                                    <span className="mt-0.5 flex-shrink-0">
                                        {project.visibility === 'private' ? (
                                            <Lock className="h-3.5 w-3.5 text-muted-foreground/50" />
                                        ) : (
                                            <Globe className="h-3.5 w-3.5 text-muted-foreground/50" />
                                        )}
                                    </span>
                                </div>

                                {/* Description */}
                                <p className="mt-1.5 line-clamp-2 flex-1 text-[13px] leading-relaxed text-muted-foreground">
                                    {project.description || t('common.noDescription')}
                                </p>

                                {/* Footer: badges + date */}
                                <div className="mt-3 flex items-center justify-between gap-2 border-t border-border/40 pt-3">
                                    <div className="flex items-center gap-1.5">
                                        <Badge variant="secondary" className="text-[11px] px-2 py-0">
                                            {project.language || t('common.notAvailable')}
                                        </Badge>
                                        <Badge variant="outline" className="text-[11px] px-2 py-0">
                                            {project.visibility === 'private' ? t('newProject.private') : t('newProject.public')}
                                        </Badge>
                                    </div>
                                    <span className="text-[11px] text-muted-foreground/60">
                                        {t('projects.updated', { date: formatDate(project.updated_at, locale) })}
                                    </span>
                                </div>
                            </div>
                        </Link>
                    ))}
                </div>
            )}
        </div>
    )
}
