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
            <div className="rounded-[24px] border border-red-200 bg-red-50 p-6 text-sm font-semibold text-red-700">
                {t('projects.failedToLoad')}
            </div>
        )
    }

    return (
        <div className="app-page">
            <section className="app-hero-panel p-6 sm:p-7">
                <div className="app-page-header">
                    <div>
                        <p className="app-kicker">{t('projects.kicker')}</p>
                        <h1 className="app-title mt-2">{t('projects.title')}</h1>
                        <p className="app-subtitle mt-2 max-w-3xl">{t('projects.subtitle')}</p>
                    </div>
                    <Link href="/projects/new">
                        <Button>
                            <Plus className="mr-1.5 h-4 w-4" />
                            {t('layout.newProject')}
                        </Button>
                    </Link>
                </div>

                <div className="mt-6 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                    {[
                        { label: t('projects.stats.total'), value: stats.total },
                        { label: t('projects.stats.private'), value: stats.privateCount },
                        { label: t('projects.stats.public'), value: stats.publicCount },
                        { label: t('projects.stats.languages'), value: stats.languages },
                    ].map((item) => (
                        <div key={item.label} className="app-stat-tile">
                            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{item.label}</p>
                            <p className="mt-3 text-3xl font-extrabold tracking-[-0.05em] text-slate-900">{item.value}</p>
                        </div>
                    ))}
                </div>
            </section>

            <section className="mt-4 rounded-[28px] border border-[rgba(148,121,92,0.18)] bg-white/76 p-3 shadow-[0_16px_30px_rgba(21,33,42,0.05)]">
                <label className="flex items-center gap-2 rounded-[18px] border border-[rgba(148,121,92,0.18)] bg-[rgba(255,255,255,0.86)] px-4 py-3">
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
                    <Card className="border-dashed border-[rgba(148,121,92,0.28)] bg-[rgba(255,255,255,0.5)]">
                        <CardContent className="py-14 text-center">
                            <FolderOpen className="mx-auto h-10 w-10 text-slate-400" />
                            <h2 className="mt-3 text-lg font-bold text-slate-900">{t('projects.emptyMatched')}</h2>
                            <p className="mt-1 text-sm text-slate-600">
                                {projects.length === 0 ? t('projects.emptyCreate') : t('projects.emptyAdjust')}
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
                    <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
                        {filteredProjects.map((project: Project) => (
                            <Link key={project.id} href={`/projects/${project.id}`}>
                                <Card className="h-full overflow-hidden transition hover:-translate-y-0.5 hover:border-[rgba(157,99,40,0.34)] hover:shadow-[0_18px_34px_rgba(21,33,42,0.1)]">
                                    <CardContent className="p-5">
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="min-w-0 flex-1">
                                                <p className="truncate text-lg font-bold tracking-[-0.03em] text-slate-900">{project.name}</p>
                                                <p className="mt-2 line-clamp-2 text-sm leading-6 text-slate-600">
                                                    {project.description || t('common.noDescription')}
                                                </p>
                                            </div>
                                            <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-slate-400" />
                                        </div>

                                        <div className="mt-5 flex flex-wrap items-center gap-2 text-xs font-semibold">
                                            <span className="inline-flex items-center gap-1 rounded-full border border-[rgba(148,121,92,0.18)] bg-white px-3 py-1.5 text-slate-700">
                                                {project.visibility === 'private' ? (
                                                    <Lock className="h-3.5 w-3.5" />
                                                ) : (
                                                    <Globe className="h-3.5 w-3.5" />
                                                )}
                                                {project.visibility === 'private' ? t('newProject.private') : t('newProject.public')}
                                            </span>
                                            <span className="rounded-full bg-primary-100 px-3 py-1.5 uppercase text-primary-800">
                                                {project.language || t('common.notAvailable')}
                                            </span>
                                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1.5 text-emerald-700">
                                                <Activity className="h-3.5 w-3.5" />
                                                {t('projects.active')}
                                            </span>
                                        </div>

                                        <div className="mt-5 rounded-[20px] bg-[rgba(243,229,211,0.3)] px-3.5 py-3">
                                            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                                                {t('projects.updated', { date: formatDate(project.updated_at, locale) })}
                                            </p>
                                        </div>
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
