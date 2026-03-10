'use client'

import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import Link from 'next/link'
import { Activity, ChevronRight, FolderOpen, Globe, Lock, Plus, Search } from 'lucide-react'
import { api, type Project } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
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
            <div className="flex flex-1 items-center justify-center py-12">
                <div className="h-8 w-8 animate-spin rounded-full border-b-2 border-primary-600" />
            </div>
        )
    }

    if (error) {
        return (
                <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm font-semibold text-red-700">
                    {t('projects.failedToLoad')}
                </div>
        )
    }

    return (
        <div className="flex flex-1 flex-col">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <p className="app-kicker">{t('projects.kicker')}</p>
                    <h1 className="app-title mt-1">{t('projects.title')}</h1>
                    <p className="app-subtitle mt-1">{t('projects.subtitle')}</p>
                </div>
                <Link href="/projects/new">
                    <Button>
                        <Plus className="mr-1.5 h-4 w-4" />
                        {t('layout.newProject')}
                    </Button>
                </Link>
            </div>

            <section className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {[
                    { label: t('projects.stats.total'), value: stats.total },
                    { label: t('projects.stats.private'), value: stats.privateCount },
                    { label: t('projects.stats.public'), value: stats.publicCount },
                    { label: t('projects.stats.languages'), value: stats.languages },
                ].map((item) => (
                    <Card key={item.label} className="border-slate-200">
                        <CardContent className="p-4">
                            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">{item.label}</p>
                            <p className="mt-2 text-2xl font-extrabold text-slate-900">{item.value}</p>
                        </CardContent>
                    </Card>
                ))}
            </section>

            <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-3 shadow-[0_8px_20px_rgba(15,23,42,0.05)]">
                <label className="flex items-center gap-2 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5">
                    <Search className="h-4 w-4 text-slate-500" />
                    <input
                        type="text"
                        className="w-full bg-transparent text-sm text-slate-800 outline-none placeholder:text-slate-400"
                        placeholder={t('projects.searchPlaceholder')}
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                    />
                </label>
            </section>

            <section className="mt-4 flex-1">
                {filteredProjects.length === 0 ? (
                    <Card className="border-dashed border-slate-300 bg-slate-50">
                        <CardContent className="py-14 text-center">
                            <FolderOpen className="mx-auto h-10 w-10 text-slate-400" />
                            <h2 className="mt-3 text-lg font-bold text-slate-900">{t('projects.emptyMatched')}</h2>
                            <p className="mt-1 text-sm text-slate-600">
                                {projects.length === 0
                                    ? t('projects.emptyCreate')
                                    : t('projects.emptyAdjust')}
                            </p>
                            {projects.length === 0 && (
                                <Link href="/projects/new" className="mt-4 inline-block">
                                    <Button>
                                        <Plus className="mr-1.5 h-4 w-4" />
                                        {t('projects.createProject')}
                                    </Button>
                                </Link>
                            )}
                        </CardContent>
                    </Card>
                ) : (
                    <div className="grid gap-3 lg:grid-cols-2 2xl:grid-cols-3">
                        {filteredProjects.map((project: Project) => (
                            <Link key={project.id} href={`/projects/${project.id}`}>
                                <Card className="h-full border-slate-200 transition hover:-translate-y-0.5 hover:border-primary-300 hover:shadow-[0_14px_28px_rgba(2,132,199,0.12)]">
                                    <CardContent className="p-4">
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="min-w-0 flex-1">
                                                <p className="truncate text-base font-bold text-slate-900">{project.name}</p>
                                                <p className="mt-1 line-clamp-2 text-sm text-slate-600">
                                                    {project.description || t('common.noDescription')}
                                                </p>
                                            </div>
                                            <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                                        </div>

                                        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs font-semibold">
                                            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-slate-700">
                                                {project.visibility === 'private' ? (
                                                    <Lock className="h-3.5 w-3.5" />
                                                ) : (
                                                    <Globe className="h-3.5 w-3.5" />
                                                )}
                                                {project.visibility === 'private' ? t('newProject.private') : t('newProject.public')}
                                            </span>
                                            <span className="rounded-full bg-primary-100 px-2.5 py-1 uppercase text-primary-800">
                                                {project.language || t('common.notAvailable')}
                                            </span>
                                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-emerald-700">
                                                <Activity className="h-3.5 w-3.5" />
                                                {t('projects.active')}
                                            </span>
                                        </div>

                                        <p className="mt-3 text-xs text-slate-500">{t('projects.updated', { date: formatDate(project.updated_at, locale) })}</p>
                                    </CardContent>
                                </Card>
                            </Link>
                        ))}
                    </div>
                )}
            </section>
        </div>
    )
}
