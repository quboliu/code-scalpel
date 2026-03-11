'use client'

import { useMemo, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import {
    Activity,
    AlertTriangle,
    ArrowLeft,
    CheckCircle2,
    Clock3,
    FileCode2,
    GitBranch,
    Loader2,
    Play,
    Sparkles,
    UploadCloud,
    XCircle,
} from 'lucide-react'
import { ApiError, api, type Job, type SourceUnchangedConflict } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { formatDate, getStatusColor } from '@/lib/utils'
import { useI18n } from '@/lib/i18n'

function getStatusIcon(status: string) {
    switch (status) {
        case 'success':
            return <CheckCircle2 className="h-4 w-4" />
        case 'failed':
        case 'timeout':
            return <XCircle className="h-4 w-4" />
        case 'processing':
            return <Loader2 className="h-4 w-4 animate-spin" />
        default:
            return <Clock3 className="h-4 w-4" />
    }
}

export default function ProjectDetailPage() {
    const { t, locale } = useI18n()
    const params = useParams()
    const projectId = params.id as string
    const queryClient = useQueryClient()
    const [analyzeError, setAnalyzeError] = useState('')
    const [analyzeNotice, setAnalyzeNotice] = useState('')

    const { data: project, isLoading: projectLoading } = useQuery({
        queryKey: ['project', projectId],
        queryFn: () => api.projects.get(projectId),
    })

    const { data: jobsData, isLoading: jobsLoading } = useQuery({
        queryKey: ['jobs', projectId],
        queryFn: () => api.jobs.list(projectId),
        refetchInterval: 4000,
    })

    const jobs = jobsData?.jobs || []

    const stats = useMemo(() => {
        const success = jobs.filter((j: Job) => j.status === 'success').length
        const failed = jobs.filter((j: Job) => j.status === 'failed' || j.status === 'timeout').length
        const running = jobs.filter((j: Job) => j.status === 'processing' || j.status === 'pending').length
        return {
            success,
            failed,
            running,
            latest: jobs[0],
        }
    }, [jobs])

    const analyzeMutation = useMutation({
        mutationFn: (force: boolean) => api.jobs.create(projectId, project?.language || 'go', force),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['jobs', projectId] })
            setAnalyzeError('')
            setAnalyzeNotice('')
        },
    })

    const handleAnalyze = async () => {
        setAnalyzeError('')
        setAnalyzeNotice('')
        try {
            await analyzeMutation.mutateAsync(false)
        } catch (err) {
            if (err instanceof ApiError && err.status === 409) {
                const body = err.body as SourceUnchangedConflict | undefined
                if (body?.error_code === 'source_unchanged') {
                    setAnalyzeNotice(t('projectOverview.sourceUnchangedNotice'))
                    if (!window.confirm(t('projectOverview.sourceUnchangedConfirm'))) {
                        return
                    }
                    try {
                        await analyzeMutation.mutateAsync(true)
                        return
                    } catch (forceErr) {
                        setAnalyzeError(forceErr instanceof Error ? forceErr.message : t('projectOverview.analyzeFallback'))
                        return
                    }
                }
            }
            setAnalyzeError(err instanceof Error ? err.message : t('projectOverview.analyzeFallback'))
        }
    }

    if (projectLoading) {
        return (
            <div className="flex flex-1 items-center justify-center py-12">
                <Loader2 className="h-8 w-8 animate-spin text-primary-600" />
            </div>
        )
    }

    if (!project) {
        return <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-semibold text-red-700">{t('projectOverview.notFound')}</div>
    }

    return (
        <div className="app-page">
            <div className="mb-4">
                <Link
                    href="/projects"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500 hover:text-slate-700"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    {t('common.backToProjects')}
                </Link>
            </div>

            <section className="app-hero-panel p-6 sm:p-7">
                <div className="app-page-header">
                    <div>
                        <p className="app-kicker">{t('projectOverview.kicker')}</p>
                        <h1 className="app-title mt-2">{project.name}</h1>
                        <p className="app-subtitle mt-2 max-w-3xl">{project.description || t('projectOverview.noDescription')}</p>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs font-semibold uppercase">
                        <span className="rounded-full bg-primary-100 px-3 py-1.5 text-primary-800">{project.language || t('common.notAvailable')}</span>
                        <span className="rounded-full border border-[rgba(148,121,92,0.18)] bg-white px-3 py-1.5 text-slate-700">
                            {project.visibility === 'private' ? t('newProject.private') : t('newProject.public')}
                        </span>
                        <span className="rounded-full bg-slate-950 px-3 py-1.5 text-white">{project.source_type}</span>
                    </div>
                </div>

                <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    {[
                        { label: t('projectOverview.successJobs'), value: stats.success },
                        { label: t('projectOverview.runningJobs'), value: stats.running },
                        { label: t('projectOverview.failedJobs'), value: stats.failed },
                        { label: t('projectOverview.totalJobs'), value: jobs.length },
                    ].map((item) => (
                        <div key={item.label} className="app-stat-tile">
                            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-500">{item.label}</p>
                            <p className="mt-3 text-3xl font-extrabold tracking-[-0.05em] text-slate-900">{item.value}</p>
                        </div>
                    ))}
                </div>
            </section>

            <section className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-5">
                <Card>
                    <CardContent className="p-5">
                        <div className="inline-flex h-11 w-11 items-center justify-center rounded-[18px] bg-[var(--primary-soft)] text-[var(--primary-strong)]">
                            <UploadCloud className="h-5 w-5" />
                        </div>
                        <p className="mt-4 text-lg font-bold tracking-[-0.03em] text-slate-900">{t('projectOverview.uploadSource')}</p>
                        <p className="mt-2 text-sm leading-6 text-slate-600">{t('projectOverview.uploadSourceDesc')}</p>
                        <Link href={`/projects/${projectId}/upload`} className="mt-4 inline-block w-full">
                            <Button variant="outline" size="sm" className="w-full">{t('projectOverview.openUpload')}</Button>
                        </Link>
                    </CardContent>
                </Card>

                <Card>
                    <CardContent className="p-5">
                        <div className="inline-flex h-11 w-11 items-center justify-center rounded-[18px] bg-emerald-100 text-emerald-700">
                            <Play className="h-5 w-5" />
                        </div>
                        <p className="mt-4 text-lg font-bold tracking-[-0.03em] text-slate-900">{t('projectOverview.runAnalysis')}</p>
                        <p className="mt-2 text-sm leading-6 text-slate-600">{t('projectOverview.runAnalysisDesc', { language: project.language || t('common.notAvailable') })}</p>
                        {analyzeNotice && (
                            <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-700">
                                <AlertTriangle className="h-3.5 w-3.5" />
                                {analyzeNotice}
                            </p>
                        )}
                        {analyzeError && <p className="mt-2 text-xs font-semibold text-red-700">{analyzeError}</p>}
                        <Button size="sm" className="mt-4 w-full" onClick={handleAnalyze} isLoading={analyzeMutation.isPending}>
                            {t('projectOverview.triggerJob')}
                        </Button>
                    </CardContent>
                </Card>

                <Card>
                    <CardContent className="p-5">
                        <div className="inline-flex h-11 w-11 items-center justify-center rounded-[18px] bg-sky-100 text-sky-700">
                            <GitBranch className="h-5 w-5" />
                        </div>
                        <p className="mt-4 text-lg font-bold tracking-[-0.03em] text-slate-900">{t('projectOverview.graphView')}</p>
                        <p className="mt-2 text-sm leading-6 text-slate-600">{t('projectOverview.graphViewDesc')}</p>
                        <Link href={`/projects/${projectId}/graph`} className="mt-4 inline-block w-full">
                            <Button size="sm" variant={stats.success > 0 ? 'primary' : 'outline'} className="w-full" disabled={stats.success === 0}>
                                {t('common.openGraph')}
                            </Button>
                        </Link>
                    </CardContent>
                </Card>

                <Card>
                    <CardContent className="p-5">
                        <div className="inline-flex h-11 w-11 items-center justify-center rounded-[18px] bg-amber-100 text-amber-700">
                            <FileCode2 className="h-5 w-5" />
                        </div>
                        <p className="mt-4 text-lg font-bold tracking-[-0.03em] text-slate-900">{t('projectOverview.fileBrowser')}</p>
                        <p className="mt-2 text-sm leading-6 text-slate-600">{t('projectOverview.fileBrowserDesc')}</p>
                        <Link href={`/projects/${projectId}/files`} className="mt-4 inline-block w-full">
                            <Button size="sm" variant="outline" className="w-full">
                                {t('projectOverview.browseFiles')}
                            </Button>
                        </Link>
                    </CardContent>
                </Card>

                <Card>
                    <CardContent className="p-5">
                        <div className="inline-flex h-11 w-11 items-center justify-center rounded-[18px] bg-fuchsia-100 text-fuchsia-700">
                            <Sparkles className="h-5 w-5" />
                        </div>
                        <p className="mt-4 text-lg font-bold tracking-[-0.03em] text-slate-900">{t('projectOverview.studio')}</p>
                        <p className="mt-2 text-sm leading-6 text-slate-600">{t('projectOverview.studioDesc')}</p>
                        <Link href={`/projects/${projectId}/studio`} className="mt-4 inline-block w-full">
                            <Button size="sm" variant="outline" className="w-full">
                                {t('projectOverview.openStudio')}
                            </Button>
                        </Link>
                    </CardContent>
                </Card>
            </section>

            <section className="mt-4 flex-1">
                <Card className="h-full">
                    <CardHeader className="pb-4">
                        <div className="flex flex-wrap items-end justify-between gap-3">
                            <CardTitle className="flex items-center gap-2">
                                <Activity className="h-4.5 w-4.5 text-[var(--primary)]" />
                                {t('projectOverview.timeline')}
                            </CardTitle>
                            {stats.latest ? (
                                <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${getStatusColor(stats.latest.status)}`}>
                                    {stats.latest.status}
                                </span>
                            ) : null}
                        </div>
                    </CardHeader>
                    <CardContent>
                        {jobsLoading ? (
                            <div className="flex items-center justify-center py-8">
                                <Loader2 className="h-6 w-6 animate-spin text-slate-500" />
                            </div>
                        ) : jobs.length === 0 ? (
                            <div className="rounded-[22px] border border-dashed border-[rgba(148,121,92,0.26)] bg-[rgba(243,229,211,0.22)] p-6 text-sm text-slate-600">
                                {t('projectOverview.noJobs')}
                            </div>
                        ) : (
                            <div className="space-y-3">
                                {jobs.map((job: Job) => (
                                    <div key={job.id} className="rounded-[24px] border border-[rgba(148,121,92,0.18)] bg-white/72 px-4 py-4">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div className="flex items-center gap-2">
                                                <span className={`inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold ${getStatusColor(job.status)}`}>
                                                    {getStatusIcon(job.status)}
                                                    {job.status}
                                                </span>
                                                <span className="rounded-full bg-primary-100 px-3 py-1.5 text-xs font-semibold uppercase text-primary-800">
                                                    {job.language}
                                                </span>
                                            </div>
                                            <span className="text-xs text-slate-500">{formatDate(job.created_at, locale)}</span>
                                        </div>

                                        <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-600">
                                            <span className="mono rounded-full border border-[rgba(148,121,92,0.14)] bg-white px-3 py-1.5">
                                                {t('projectOverview.jobPrefix')}: {job.id.slice(0, 8)}...
                                            </span>
                                            {job.status === 'processing' && <span>{t('projectOverview.progress')}: {job.progress}%</span>}
                                            {job.error_message && <span className="font-semibold text-red-700">{job.error_message}</span>}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </CardContent>
                </Card>
            </section>
        </div>
    )
}
