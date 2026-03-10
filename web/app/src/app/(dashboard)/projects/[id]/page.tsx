'use client'

import { useMemo, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import {
    Activity,
    ArrowLeft,
    CheckCircle2,
    Clock3,
    FileCode2,
    GitBranch,
    Loader2,
    Play,
    UploadCloud,
    XCircle,
} from 'lucide-react'
import { api, type Job } from '@/lib/api'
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
        mutationFn: () => api.jobs.create(projectId, project?.language || 'go'),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['jobs', projectId] })
            setAnalyzeError('')
        },
        onError: (err: Error) => {
            setAnalyzeError(err.message)
        },
    })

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
        <div className="flex flex-1 flex-col">
            <div className="mb-4">
                <Link
                    href="/projects"
                    className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.09em] text-slate-500 hover:text-slate-700"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    {t('common.backToProjects')}
                </Link>
            </div>

            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <p className="app-kicker">{t('projectOverview.kicker')}</p>
                    <h1 className="app-title mt-1">{project.name}</h1>
                    <p className="app-subtitle mt-1 max-w-3xl">{project.description || t('projectOverview.noDescription')}</p>
                </div>
                <div className="flex flex-wrap gap-2 text-xs font-semibold uppercase">
                    <span className="rounded-full bg-primary-100 px-3 py-1 text-primary-800">{project.language || t('common.notAvailable')}</span>
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-700">{project.visibility === 'private' ? t('newProject.private') : t('newProject.public')}</span>
                    <span className="rounded-full bg-amber-100 px-3 py-1 text-amber-700">{project.source_type}</span>
                </div>
            </div>

            <section className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {[
                    { label: t('projectOverview.successJobs'), value: stats.success },
                    { label: t('projectOverview.runningJobs'), value: stats.running },
                    { label: t('projectOverview.failedJobs'), value: stats.failed },
                    { label: t('projectOverview.totalJobs'), value: jobs.length },
                ].map((item) => (
                    <Card key={item.label}>
                        <CardContent className="p-4">
                            <p className="text-xs font-semibold uppercase tracking-[0.08em] text-slate-500">{item.label}</p>
                            <p className="mt-2 text-2xl font-extrabold text-slate-900">{item.value}</p>
                        </CardContent>
                    </Card>
                ))}
            </section>

            <section className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                <Card>
                    <CardContent className="p-4">
                        <div className="flex items-center gap-2">
                            <UploadCloud className="h-5 w-5 text-primary-700" />
                            <p className="font-bold text-slate-900">{t('projectOverview.uploadSource')}</p>
                        </div>
                        <p className="mt-1.5 text-sm text-slate-600">{t('projectOverview.uploadSourceDesc')}</p>
                        <Link href={`/projects/${projectId}/upload`} className="mt-3 inline-block">
                            <Button variant="outline" size="sm" className="w-full">{t('projectOverview.openUpload')}</Button>
                        </Link>
                    </CardContent>
                </Card>

                <Card>
                    <CardContent className="p-4">
                        <div className="flex items-center gap-2">
                            <Play className="h-5 w-5 text-emerald-700" />
                            <p className="font-bold text-slate-900">{t('projectOverview.runAnalysis')}</p>
                        </div>
                        <p className="mt-1.5 text-sm text-slate-600">{t('projectOverview.runAnalysisDesc', { language: project.language || t('common.notAvailable') })}</p>
                        {analyzeError && <p className="mt-2 text-xs font-semibold text-red-700">{analyzeError}</p>}
                        <Button
                            size="sm"
                            className="mt-3 w-full"
                            onClick={() => analyzeMutation.mutate()}
                            isLoading={analyzeMutation.isPending}
                        >
                            {t('projectOverview.triggerJob')}
                        </Button>
                    </CardContent>
                </Card>

                <Card>
                    <CardContent className="p-4">
                        <div className="flex items-center gap-2">
                            <GitBranch className="h-5 w-5 text-cyan-700" />
                            <p className="font-bold text-slate-900">{t('projectOverview.graphView')}</p>
                        </div>
                        <p className="mt-1.5 text-sm text-slate-600">{t('projectOverview.graphViewDesc')}</p>
                        <Link href={`/projects/${projectId}/graph`} className="mt-3 inline-block w-full">
                            <Button size="sm" variant={stats.success > 0 ? 'primary' : 'outline'} className="w-full" disabled={stats.success === 0}>
                                {t('common.openGraph')}
                            </Button>
                        </Link>
                    </CardContent>
                </Card>

                <Card>
                    <CardContent className="p-4">
                        <div className="flex items-center gap-2">
                            <FileCode2 className="h-5 w-5 text-amber-700" />
                            <p className="font-bold text-slate-900">{t('projectOverview.fileBrowser')}</p>
                        </div>
                        <p className="mt-1.5 text-sm text-slate-600">{t('projectOverview.fileBrowserDesc')}</p>
                        <Link href={`/projects/${projectId}/files`} className="mt-3 inline-block w-full">
                            <Button size="sm" variant="outline" className="w-full">
                                {t('projectOverview.browseFiles')}
                            </Button>
                        </Link>
                    </CardContent>
                </Card>
            </section>

            <section className="mt-4 flex-1">
                <Card className="h-full">
                    <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                            <Activity className="h-4.5 w-4.5 text-primary-700" />
                            {t('projectOverview.timeline')}
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        {jobsLoading ? (
                            <div className="flex items-center justify-center py-8">
                                <Loader2 className="h-6 w-6 animate-spin text-slate-500" />
                            </div>
                        ) : jobs.length === 0 ? (
                            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-sm text-slate-600">
                                {t('projectOverview.noJobs')}
                            </div>
                        ) : (
                            <div className="space-y-2">
                                {jobs.map((job: Job) => (
                                    <div
                                        key={job.id}
                                        className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-3"
                                    >
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div className="flex items-center gap-2">
                                                <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${getStatusColor(job.status)}`}>
                                                    {getStatusIcon(job.status)}
                                                    {job.status}
                                                </span>
                                                <span className="rounded-full bg-primary-100 px-2.5 py-1 text-xs font-semibold uppercase text-primary-800">
                                                    {job.language}
                                                </span>
                                            </div>
                                            <span className="text-xs text-slate-500">{formatDate(job.created_at, locale)}</span>
                                        </div>

                                        <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-600">
                                            <span className="mono">{t('projectOverview.jobPrefix')}: {job.id.slice(0, 8)}...</span>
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
