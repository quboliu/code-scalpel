'use client'

import { useMemo, useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import {
    Activity,
    CheckCircle2,
    ChevronRight,
    Clock3,
    FileCode2,
    Flame,
    GitBranch,
    Loader2,
    MessageSquare,
    Play,
    Sparkles,
    UploadCloud,
    XCircle,
} from 'lucide-react'
import { toast } from 'sonner'
import { ApiError, api, type Job, type SourceUnchangedConflict } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { Separator } from '@/components/ui/separator'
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

    const [algorithm, setAlgorithm] = useState('cha')
    const [filterStdlib, setFilterStdlib] = useState(false)

    const analyzeMutation = useMutation({
        mutationFn: (force: boolean) => api.jobs.create(
            projectId,
            project?.language || 'go',
            force,
            { algorithm, filter_stdlib: filterStdlib },
        ),
        onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: ['jobs', projectId] })
        },
    })

    const handleAnalyze = async () => {
        try {
            await analyzeMutation.mutateAsync(false)
        } catch (err) {
            if (err instanceof ApiError && err.status === 409) {
                const body = err.body as SourceUnchangedConflict | undefined
                if (body?.error_code === 'source_unchanged') {
                    toast.info(t('projectOverview.sourceUnchangedNotice'))
                    if (!window.confirm(t('projectOverview.sourceUnchangedConfirm'))) {
                        return
                    }
                    try {
                        await analyzeMutation.mutateAsync(true)
                        return
                    } catch (forceErr) {
                        toast.error(forceErr instanceof Error ? forceErr.message : t('projectOverview.analyzeFallback'))
                        return
                    }
                }
            }
            toast.error(err instanceof Error ? err.message : t('projectOverview.analyzeFallback'))
        }
    }

    if (projectLoading) {
        return (
            <div className="space-y-6">
                <Skeleton className="h-4 w-40" />
                <div className="space-y-2">
                    <Skeleton className="h-8 w-64" />
                    <Skeleton className="h-4 w-96" />
                </div>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                    {Array.from({ length: 4 }).map((_, i) => (
                        <Skeleton key={i} className="h-20" />
                    ))}
                </div>
            </div>
        )
    }

    if (!project) {
        return (
            <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-sm font-medium text-destructive">
                {t('projectOverview.notFound')}
            </div>
        )
    }

    const actionCards = [
        {
            icon: <UploadCloud className="h-4 w-4" />,
            title: t('projectOverview.uploadSource'),
            desc: t('projectOverview.uploadSourceDesc'),
            action: (
                <Link href={`/projects/${projectId}/upload`} className="w-full">
                    <Button variant="outline" size="sm" className="w-full">{t('projectOverview.openUpload')}</Button>
                </Link>
            ),
        },
        {
            icon: <Play className="h-4 w-4" />,
            title: t('projectOverview.runAnalysis'),
            desc: t('projectOverview.runAnalysisDesc', { language: project.language || t('common.notAvailable') }),
            action: (
                <div className="w-full space-y-2">
                    {project.language === 'go' && (
                        <div className="flex gap-2 items-center text-xs">
                            <select
                                value={algorithm}
                                onChange={(e) => setAlgorithm(e.target.value)}
                                className="h-7 rounded border bg-background px-2 text-xs"
                            >
                                <option value="cha">CHA</option>
                                <option value="rta">RTA</option>
                                <option value="static">Static</option>
                                <option value="vta">VTA (highest precision)</option>
                            </select>
                            <label className="flex items-center gap-1 whitespace-nowrap">
                                <input
                                    type="checkbox"
                                    checked={filterStdlib}
                                    onChange={(e) => setFilterStdlib(e.target.checked)}
                                    className="h-3 w-3"
                                />
                                {locale === 'zh' ? '过滤标准库' : 'Filter stdlib'}
                            </label>
                        </div>
                    )}
                    <Button size="sm" className="w-full" onClick={handleAnalyze} isLoading={analyzeMutation.isPending}>
                        {t('projectOverview.triggerJob')}
                    </Button>
                </div>
            ),
        },
        {
            icon: <GitBranch className="h-4 w-4" />,
            title: t('projectOverview.graphView'),
            desc: t('projectOverview.graphViewDesc'),
            action: (
                <Link href={`/projects/${projectId}/graph`} className="w-full">
                    <Button size="sm" variant={stats.success > 0 ? 'primary' : 'outline'} className="w-full" disabled={stats.success === 0}>
                        {t('common.openGraph')}
                    </Button>
                </Link>
            ),
        },
        {
            icon: <MessageSquare className="h-4 w-4" />,
            title: locale === 'zh' ? '智能问答 & 查询' : 'Q&A & Query',
            desc: locale === 'zh' ? '用自然语言提问或直接编写 Cypher 查询' : 'Ask in natural language or write Cypher queries',
            action: (
                <Link href={`/projects/${projectId}/qa`} className="w-full">
                    <Button size="sm" variant={stats.success > 0 ? 'primary' : 'outline'} className="w-full" disabled={stats.success === 0}>
                        {locale === 'zh' ? '开始问答' : 'Start Q&A'}
                    </Button>
                </Link>
            ),
        },
        {
            icon: <FileCode2 className="h-4 w-4" />,
            title: t('projectOverview.fileBrowser'),
            desc: t('projectOverview.fileBrowserDesc'),
            action: (
                <Link href={`/projects/${projectId}/files`} className="w-full">
                    <Button size="sm" variant="outline" className="w-full">
                        {t('projectOverview.browseFiles')}
                    </Button>
                </Link>
            ),
        },
        {
            icon: <Flame className="h-4 w-4" />,
            title: locale === 'zh' ? '性能分析' : 'Profiling',
            desc: locale === 'zh' ? '上传 pprof 文件查看 CPU/内存热点' : 'Upload pprof files to view CPU/memory hotspots',
            action: (
                <Link href={`/projects/${projectId}/profile`} className="w-full">
                    <Button size="sm" variant="outline" className="w-full">
                        {locale === 'zh' ? '查看性能' : 'View Profile'}
                    </Button>
                </Link>
            ),
        },
        {
            icon: <Sparkles className="h-4 w-4" />,
            title: t('projectOverview.studio'),
            desc: t('projectOverview.studioDesc'),
            action: (
                <Link href={`/projects/${projectId}/studio`} className="w-full">
                    <Button size="sm" variant="outline" className="w-full">
                        {t('projectOverview.openStudio')}
                    </Button>
                </Link>
            ),
        },
    ]

    return (
        <div className="space-y-6">
            <nav className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Link href="/projects" className="hover:text-foreground transition-colors">
                    {t('common.backToProjects')}
                </Link>
                <ChevronRight className="h-3.5 w-3.5" />
                <span className="text-foreground font-medium">{project.name}</span>
            </nav>

            <div className="flex items-start justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-foreground">{project.name}</h1>
                    <p className="mt-1 text-sm text-muted-foreground">{project.description || t('projectOverview.noDescription')}</p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                    <Badge variant="secondary">{project.language || t('common.notAvailable')}</Badge>
                    <Badge variant="outline">
                        {project.visibility === 'private' ? t('newProject.private') : t('newProject.public')}
                    </Badge>
                    <Badge>{project.source_type}</Badge>
                </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {[
                    { label: t('projectOverview.successJobs'), value: stats.success },
                    { label: t('projectOverview.runningJobs'), value: stats.running },
                    { label: t('projectOverview.failedJobs'), value: stats.failed },
                    { label: t('projectOverview.totalJobs'), value: jobs.length },
                ].map((item) => (
                    <Card key={item.label}>
                        <CardContent className="p-4">
                            <p className="text-xs font-medium text-muted-foreground">{item.label}</p>
                            <p className="mt-1 text-2xl font-bold text-foreground">{item.value}</p>
                        </CardContent>
                    </Card>
                ))}
            </div>

            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
                {actionCards.map((card) => (
                    <Card key={card.title}>
                        <CardContent className="flex h-full flex-col p-4">
                            <div className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-muted text-muted-foreground">
                                {card.icon}
                            </div>
                            <p className="mt-3 text-sm font-semibold text-foreground">{card.title}</p>
                            <p className="mt-1 flex-1 text-xs text-muted-foreground leading-relaxed">{card.desc}</p>
                            <div className="mt-3">{card.action}</div>
                        </CardContent>
                    </Card>
                ))}
            </div>

            <Card>
                <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                        <CardTitle className="flex items-center gap-2 text-base">
                            <Activity className="h-4 w-4 text-muted-foreground" />
                            {t('projectOverview.timeline')}
                        </CardTitle>
                        {stats.latest && (
                            <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${getStatusColor(stats.latest.status)}`}>
                                {stats.latest.status}
                            </span>
                        )}
                    </div>
                </CardHeader>
                <CardContent>
                    {jobsLoading ? (
                        <div className="space-y-3">
                            {Array.from({ length: 3 }).map((_, i) => (
                                <Skeleton key={i} className="h-16" />
                            ))}
                        </div>
                    ) : jobs.length === 0 ? (
                        <div className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
                            {t('projectOverview.noJobs')}
                        </div>
                    ) : (
                        <div className="space-y-2">
                            {jobs.map((job: Job, index: number) => (
                                <div key={job.id}>
                                    <div className="flex items-center justify-between gap-3 py-2">
                                        <div className="flex items-center gap-2">
                                            <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${getStatusColor(job.status)}`}>
                                                {getStatusIcon(job.status)}
                                                {job.status}
                                            </span>
                                            <Badge variant="secondary" className="text-xs uppercase">
                                                {job.language}
                                            </Badge>
                                            <span className="font-mono text-xs text-muted-foreground">
                                                {t('projectOverview.jobPrefix')}: {job.id.slice(0, 8)}
                                            </span>
                                            {job.status === 'processing' && (
                                                <span className="text-xs text-muted-foreground">{t('projectOverview.progress')}: {job.progress}%</span>
                                            )}
                                            {job.error_message && (
                                                <span className="text-xs font-medium text-destructive">{job.error_message}</span>
                                            )}
                                        </div>
                                        <span className="shrink-0 text-xs text-muted-foreground">{formatDate(job.created_at, locale)}</span>
                                    </div>
                                    {index < jobs.length - 1 && <Separator />}
                                </div>
                            ))}
                        </div>
                    )}
                </CardContent>
            </Card>
        </div>
    )
}
